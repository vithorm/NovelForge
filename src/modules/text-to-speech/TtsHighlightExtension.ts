import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { buildPmTextMapping } from '../editor/pmTextMapper';

export interface TtsHighlightPayload {
  active: boolean;
  sentenceFrom: number;
  sentenceTo: number;
  paraFrom: number;
  paraTo: number;
}

export const ttsHighlightPluginKey = new PluginKey<DecorationSet>('novelforge-tts-highlights');

export const TtsHighlightExtension = Extension.create({
  name: 'ttsHighlight',

  addProseMirrorPlugins() {
    const buildDecorations = (
      doc: Parameters<typeof buildPmTextMapping>[0],
      payload: TtsHighlightPayload
    ): DecorationSet => {
      if (!payload.active || payload.sentenceTo <= payload.sentenceFrom) {
        return DecorationSet.empty;
      }

      const { toPmRange } = buildPmTextMapping(doc);
      const decorations: Decoration[] = [];

      if (payload.paraTo > payload.paraFrom) {
        const pRange = toPmRange(payload.paraFrom, payload.paraTo);
        if (pRange) {
          decorations.push(Decoration.inline(pRange.from, pRange.to, { class: 'nf-tts-active-para' }));
        }
      }

      const sRange = toPmRange(payload.sentenceFrom, payload.sentenceTo);
      if (sRange) {
        decorations.push(Decoration.inline(sRange.from, sRange.to, { class: 'nf-tts-active-sentence' }));
      }

      return DecorationSet.create(doc, decorations);
    };

    return [
      new Plugin<DecorationSet>({
        key: ttsHighlightPluginKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, oldSet, _oldState, newState) => {
            const meta = tr.getMeta(ttsHighlightPluginKey) as TtsHighlightPayload | undefined;
            if (meta !== undefined) {
              return buildDecorations(newState.doc, meta);
            }
            if (tr.docChanged) {
              return oldSet.map(tr.mapping, tr.doc);
            }
            return oldSet;
          },
        },
        props: {
          decorations(state) {
            return ttsHighlightPluginKey.getState(state);
          },
        },
      }),
    ];
  },
});
