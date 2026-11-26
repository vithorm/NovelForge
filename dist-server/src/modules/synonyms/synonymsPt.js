const PT_LITERARY_THESAURUS = {
    // === VERBOS DE FALA, PERCEPÇÃO E PENSAMENTO ===
    olhou: {
        grammarClass: 'Verbo (olhar · pretérito)',
        definition: 'Dirigir a vista ou a atenção visual para algo ou alguém.',
        lemma: 'olhar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['fitou', 'encarou', 'observou', 'mirou', 'contemplou', 'espiou'],
        formal: ['examinou', 'perscrutou', 'inspecionou', 'vislumbrou'],
        simple: ['viu', 'notou', 'reparou'],
        narrative: ['lançou um olhar', 'cravou os olhos', 'varreu com o olhar', 'ergueu a vista'],
        antonyms: ['desviou o olhar', 'ignorou', 'fechou os olhos'],
        contextHints: [
            { keywords: ['raiva', 'fúria', 'ódio', 'inimigo', 'duelo'], preferred: ['encarou', 'fuzilou com o olhar', 'fitou'] },
            { keywords: ['longe', 'horizonte', 'céu', 'noite', 'janela'], preferred: ['contemplou', 'vislumbrou', 'observou'] },
            { keywords: ['segredo', 'porta', 'fresta', 'escuro'], preferred: ['espiou', 'perscrutou', 'espreitou'] },
        ],
    },
    olhar: {
        grammarClass: 'Verbo / Substantivo',
        definition: 'Ato de dirigir os olhos para algo; expressão visual.',
        lemma: 'olhar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['fitar', 'observar', 'mirar', 'contemplar', 'encarar'],
        formal: ['perscrutar', 'examinar', 'inspecionar', 'vislumbrar'],
        simple: ['ver', 'notar', 'reparar', 'dar uma olhada'],
        narrative: ['espreitar', 'cravar a vista', 'acompanhar com os olhos'],
        antonyms: ['ignorar', 'desviar', 'desviar o olhar'],
    },
    fitar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Olhar fixamente, mantendo a vista presa a alguém ou algo.',
        lemma: 'fitar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['encarar', 'olhar', 'mirar', 'observar', 'contemplar'],
        formal: ['perscrutar', 'escrutinar', 'examinar'],
        simple: ['olhar fixo', 'ver de perto'],
        narrative: ['cravar os olhos', 'manter a vista fixa'],
        antonyms: ['desviar o olhar', 'ignorar', 'desatender'],
    },
    observar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Examinar com atenção; notar com cuidado.',
        lemma: 'observar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['notar', 'perceber', 'olhar', 'examinar', 'acompanhar'],
        formal: ['contemplar', 'analisar', 'inspecionar', 'perscrutar'],
        simple: ['ver', 'reparar', 'prestar atenção'],
        narrative: ['espreitar', 'estudar em silêncio', 'vigiar'],
        antonyms: ['ignorar', 'negligenciar', 'desperceber'],
    },
    disse: {
        grammarClass: 'Verbo (dizer · pretérito)',
        definition: 'Expressar pensamento ou fala por meio de palavras.',
        lemma: 'dizer',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['falou', 'respondeu', 'comentou', 'declarou', 'afirmou'],
        formal: ['proferiu', 'enunciou', 'replicou', 'asseverou'],
        simple: ['contou', 'falou', 'explicou'],
        narrative: ['murmurou', 'sussurrou', 'retorquiu', 'rosnou', 'segredou', 'observou'],
        antonyms: ['calou-se', 'silenciou', 'emudeceu'],
        contextHints: [
            { keywords: ['?', 'quem', 'como', 'por que', 'onde'], preferred: ['perguntou', 'indagou', 'inquiriu'] },
            { keywords: ['baixo', 'silêncio', 'segredo', 'ouvido'], preferred: ['sussurrou', 'murmurou', 'segredou'] },
            { keywords: ['raiva', 'grito', 'fúria', 'alto'], preferred: ['bradou', 'vociferou', 'retrucou'] },
            { keywords: ['triste', 'cansado', 'suspiro'], preferred: ['suspirou', 'balbuciou', 'murmurou'] },
        ],
    },
    dizer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Manifestar por meio de palavras; expressar algo verbalmente.',
        lemma: 'dizer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['falar', 'declarar', 'afirmar', 'expressar', 'comentar'],
        formal: ['proferir', 'enunciar', 'asseverar', 'expor'],
        simple: ['contar', 'falar', 'explicar'],
        narrative: ['murmurar', 'confidenciar', 'sussurrar', 'proclamar'],
        antonyms: ['calar', 'silenciar', 'omitir'],
    },
    falou: {
        grammarClass: 'Verbo (falar · pretérito)',
        definition: 'Articular palavras; comunicar-se verbalmente.',
        lemma: 'falar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['disse', 'comentou', 'expressou', 'relatou'],
        formal: ['discursou', 'manifestou', 'proferiu'],
        simple: ['contou', 'conversou', 'mencionou'],
        narrative: ['murmurou', 'soltou', 'emendou', 'retrucou'],
        antonyms: ['calou', 'silenciou'],
    },
    falar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Comunicar-se por meio da voz; articular palavras.',
        lemma: 'falar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['dizer', 'conversar', 'dialogar', 'expressar', 'relatar'],
        formal: ['discursar', 'proferir', 'manifestar', 'palestrar'],
        simple: ['contar', 'bater papo', 'dizer'],
        narrative: ['confidenciar', 'murmurar', 'desabafar', 'declarar'],
        antonyms: ['calar', 'emudecer', 'silenciar'],
    },
    perguntar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Dirigir questão a alguém para obter resposta ou esclarecimento.',
        lemma: 'perguntar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['questionar', 'indagar', 'interrogar', 'consultar'],
        formal: ['inquirir', 'arguir', 'investigar', 'sondar'],
        simple: ['pedir', 'querer saber', 'fazer uma pergunta'],
        narrative: ['pressionar por respostas', 'sondar com cautela'],
        antonyms: ['responder', 'replicar', 'afirmar'],
    },
    responder: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Dar resposta; manifestar-se diante de pergunta ou estímulo.',
        lemma: 'responder',
        pos: 'verb',
        verbForm: 'inf',
        general: ['replicar', 'retrucar', 'rebater', 'retorquir', 'esclarecer'],
        formal: ['contrapor', 'objetar', 'manifestar'],
        simple: ['falar de volta', 'explicar', 'dizer'],
        narrative: ['devolver', 'cortar a fala', 'rebater de pronto'],
        antonyms: ['perguntar', 'calar', 'ignorar'],
    },
    gritar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Soltar a voz com grande força e volume.',
        lemma: 'gritar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['berrar', 'bradar', 'exclamar', 'clamar', 'urrar'],
        formal: ['vociferar', 'bramar', 'proclamar'],
        simple: ['falar alto', 'berrar', 'chamar alto'],
        narrative: ['rugir', 'rasgar o ar com a voz', 'esbravejar'],
        antonyms: ['sussurrar', 'murmurar', 'calar'],
    },
    sussurrar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Falar em tom muito baixo, quase sem som.',
        lemma: 'sussurrar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['murmurar', 'segredar', 'cochichar', 'ciciar'],
        formal: ['confidenciar', 'balbuciar', 'proferir em voz baixa'],
        simple: ['falar baixinho', 'soprar palavras'],
        narrative: ['deixar escapar num sopro', 'segredar ao ouvido'],
        antonyms: ['gritar', 'berrar', 'vociferar'],
    },
    murmurar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Proferir palavras em voz baixa ou pouco distinta.',
        lemma: 'murmurar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['sussurrar', 'resmungar', 'balbuciar', 'cochichar'],
        formal: ['musitar', 'confidenciar', 'ciciar'],
        simple: ['falar baixo', 'resmungar'],
        narrative: ['deixar escapar entre os dentes', 'soprar em voz baixa'],
        antonyms: ['gritar', 'bradar', 'proclamar'],
    },
    chorar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Derramar lágrimas por dor, tristeza ou forte emoção.',
        lemma: 'chorar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['soluçar', 'prantear', 'lacrimejar', 'lamentar'],
        formal: ['verter lágrimas', 'carpintejar', 'deplorar'],
        simple: ['choramingar', 'derramar lágrimas'],
        narrative: ['desabar em lágrimas', 'deixar o rosto molhar-se'],
        antonyms: ['sorrir', 'rir', 'alegrar'],
    },
    sorriu: {
        grammarClass: 'Verbo (sorrir · pretérito)',
        definition: 'Fazer expressão de alegria, ironia ou simpatia com os lábios.',
        lemma: 'sorrir',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['riu', 'abriu um sorriso', 'esboçou um sorriso'],
        formal: ['manifestou regozijo', 'condescendeu com um sorriso'],
        simple: ['riu', 'achou graça'],
        narrative: ['curvou os lábios', 'esboçou um meio-sorriso', 'abriu um sorriso discreto'],
        antonyms: ['franziu a testa', 'fechou o semblante', 'chorou'],
    },
    sorrir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Contrair os lábios em expressão de alegria, ternura ou ironia.',
        lemma: 'sorrir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['rir', 'esboçar um sorriso', 'alegrar'],
        formal: ['regozijar', 'mostrar contentamento'],
        simple: ['dar um sorriso', 'achar graça'],
        narrative: ['curvar os lábios', 'iluminar o rosto'],
        antonyms: ['chorar', 'entristecer', 'carrancar'],
    },
    rir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Manifestar alegria ou divertimento com sons e expressão facial.',
        lemma: 'rir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['gargalhar', 'sorrir', 'caçoar', 'gracejar'],
        formal: ['regozijar', 'galhofar', 'escarnecer'],
        simple: ['dar risada', 'achar graça'],
        narrative: ['soltar uma gargalhada', 'romper em risos'],
        antonyms: ['chorar', 'soluçar', 'lamentar'],
    },
    pensou: {
        grammarClass: 'Verbo (pensar · pretérito)',
        definition: 'Formar ideias na mente; refletir sobre algo.',
        lemma: 'pensar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['refletiu', 'ponderou', 'imaginou', 'considerou', 'supôs'],
        formal: ['cogitou', 'raciocinou', 'deliberou', 'elucubrou'],
        simple: ['achou', 'lembrou', 'calculou'],
        narrative: ['questionou-se', 'ruminou a ideia', 'deixou a mente vagar'],
        antonyms: ['esqueceu', 'agiu por impulso'],
    },
    pensar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Exercer o pensamento; refletir, imaginar ou ponderar.',
        lemma: 'pensar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['refletir', 'ponderar', 'imaginar', 'considerar', 'avaliar'],
        formal: ['cogitar', 'deliberar', 'raciocinar', 'meditar'],
        simple: ['achar', 'imaginar', 'ter ideia'],
        narrative: ['ruminar', 'mergulhar em pensamentos', 'questionar-se'],
        antonyms: ['esquecer', 'ignorar'],
    },
    sentiu: {
        grammarClass: 'Verbo (sentir · pretérito)',
        definition: 'Experimentar sensação física ou estado emocional.',
        lemma: 'sentir',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['percebeu', 'notou', 'experimentou', 'pressentiu'],
        formal: ['vivenciou', 'apercebeu-se', 'constatou'],
        simple: ['notou', 'achou', 'viu'],
        narrative: ['foi tomado por', 'experimentou na pele', 'pressentiu'],
        antonyms: ['ignorou', 'permaneceu insensível'],
    },
    sentir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Receber impressão física ou emocional; perceber.',
        lemma: 'sentir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['perceber', 'notar', 'experimentar', 'pressentir'],
        formal: ['vivenciar', 'aperceber-se', 'constatar'],
        simple: ['notar', 'perceber', 'ter sensação'],
        narrative: ['ser tomado por', 'absorver', 'sentir na pele'],
        antonyms: ['ignorar', 'entorpecer'],
    },
    percebeu: {
        grammarClass: 'Verbo (perceber · pretérito)',
        definition: 'Tomar consciência ou conhecimento de algo pelos sentidos ou intelecto.',
        lemma: 'perceber',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['notou', 'reparou', 'compreendeu', 'constatou', 'descobriu'],
        formal: ['apercebeu-se', 'discerniu', 'depreendeu', 'verificou'],
        simple: ['viu', 'entendeu', 'deu-se conta'],
        narrative: ['sentiu o peso de', 'compreendeu num lampejo', 'captou'],
        antonyms: ['ignorou', 'deixou passar', 'desconheceu'],
    },
    perceber: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Notar pelos sentidos ou compreender pelo entendimento.',
        lemma: 'perceber',
        pos: 'verb',
        verbForm: 'inf',
        general: ['notar', 'reparar', 'compreender', 'constatar', 'descobrir'],
        formal: ['discernir', 'depreender', 'verificar', 'aperceber'],
        simple: ['ver', 'entender', 'dar-se conta'],
        narrative: ['captar no ar', 'compreender num lampejo'],
        antonyms: ['ignorar', 'desconhecer', 'omitir'],
    },
    entender: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Apreender o significado ou a razão de algo.',
        lemma: 'entender',
        pos: 'verb',
        verbForm: 'inf',
        general: ['compreender', 'assimilar', 'perceber', 'captar', 'entrevêr'],
        formal: ['discernir', 'apreender', 'depreender', 'interpretar'],
        simple: ['pegar', 'ver claro', 'saber'],
        narrative: ['decifrar', 'enxergar por inteiro'],
        antonyms: ['ignorar', 'confundir', 'desconhecer'],
    },
    saber: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter conhecimento, informação ou domínio sobre algo.',
        lemma: 'saber',
        pos: 'verb',
        verbForm: 'inf',
        general: ['conhecer', 'compreender', 'dominar', 'reconhecer', 'entender'],
        formal: ['detém conhecimento', 'discernir', 'estar ciente'],
        simple: ['estar por dentro', 'ter certeza', 'entender'],
        narrative: ['guardar consigo a certeza', 'conhecer de perto'],
        antonyms: ['ignorar', 'desconhecer', 'duvidar'],
    },
    lembrar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Trazer à memória; recordar algo passado.',
        lemma: 'lembrar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['recordar', 'rememorar', 'evocar', 'relembrar'],
        formal: ['memorizar', 'comemorar', 'avivar na memória'],
        simple: ['ter em mente', 'não esquecer'],
        narrative: ['resgatar da memória', 'revisitar em pensamento'],
        antonyms: ['esquecer', 'omitir', 'apagar'],
    },
    esquecer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Perder da memória; deixar de lembrar ou dar atenção.',
        lemma: 'esquecer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['omitir', 'deslembrar', 'ignorar', 'desprezar'],
        formal: ['preterir', 'obliterar', 'descurar'],
        simple: ['deixar pra lá', 'perder da cabeça'],
        narrative: ['enterrar no passado', 'deixar apagar-se da mente'],
        antonyms: ['lembrar', 'recordar', 'preservar'],
    },
    // === VERBOS DE MOVIMENTO E AÇÃO ===
    caminhou: {
        grammarClass: 'Verbo (caminhar · pretérito)',
        definition: 'Deslocar-se a pé; percorrer um trajeto.',
        lemma: 'caminhar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['andou', 'seguiu', 'avançou', 'marchou', 'percorreu'],
        formal: ['deambulou', 'transitou', 'prosseguiu'],
        simple: ['andou', 'foi', 'passou'],
        narrative: ['atravessou', 'vagueou', 'esgueirou-se'],
        antonyms: ['parou', 'estacou', 'recuou'],
        contextHints: [
            { keywords: ['noite', 'silêncio', 'sombra'], preferred: ['esgueirou-se', 'deslizou', 'avançou'] },
            { keywords: ['cansado', 'ferido', 'peso'], preferred: ['arrastou-se', 'cambaleou', 'avançou'] },
        ],
    },
    caminhar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Mover-se a pé dando passos sucessivos.',
        lemma: 'caminhar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['andar', 'seguir', 'avançar', 'marchar', 'percorrer'],
        formal: ['deambular', 'transitar', 'prosseguir'],
        simple: ['andar', 'ir a pé', 'passar'],
        narrative: ['vaguear', 'atravessar', 'passear'],
        antonyms: ['parar', 'estacar', 'permanecer'],
    },
    andar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Mover-se dando passos; deslocar-se.',
        lemma: 'andar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['caminhar', 'marchar', 'seguir', 'avançar', 'percorrer'],
        formal: ['transitar', 'deambular', 'locomover'],
        simple: ['passear', 'circular', 'ir'],
        narrative: ['vaguear', 'perambular', 'atravessar'],
        antonyms: ['parar', 'estacar', 'imobilizar'],
    },
    correu: {
        grammarClass: 'Verbo (correr · pretérito)',
        definition: 'Mover-se com rapidez usando os pés.',
        lemma: 'correr',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['disparou', 'acelerou', 'fugiu', 'precipitou-se'],
        formal: ['apurou o passo', 'precipitou-se', 'lançou-se'],
        simple: ['foi depressa', 'saiu correndo'],
        narrative: ['disparou em disparada', 'rasgou o corredor', 'saltou adiante'],
        antonyms: ['parou', 'estacou', 'caminhou devagar'],
    },
    correr: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Deslocar-se com velocidade; apressar-se.',
        lemma: 'correr',
        pos: 'verb',
        verbForm: 'inf',
        general: ['disparar', 'acelerar', 'fugir', 'apressar', 'voar'],
        formal: ['apressar o passo', 'lançar-se', 'evadir-se'],
        simple: ['ir depressa', 'sair correndo'],
        narrative: ['romper em disparada', 'avançar em flecha'],
        antonyms: ['parar', 'deter', 'andar devagar'],
    },
    fugir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Afastar-se rapidamente de perigo, perseguição ou obrigação.',
        lemma: 'fugir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['escapar', 'evadir', 'esquivar', 'desaparecer', 'partir'],
        formal: ['esquivar-se', 'evadir-se', 'desertar', 'homiziar-se'],
        simple: ['correr', 'sumir', 'dar o fora'],
        narrative: ['sumir nas sombras', 'desaparecer sem rastros'],
        antonyms: ['enfrentar', 'permanecer', 'resistir'],
    },
    começou: {
        grammarClass: 'Verbo (começar · pretérito)',
        definition: 'Dar início a uma ação, processo ou estado.',
        lemma: 'começar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['iniciou', 'principiou', 'passou a', 'pôs-se a', 'deu início'],
        formal: ['encetou', 'inaugurou', 'instaurou', 'empreendeu'],
        simple: ['abriu', 'partiu para', 'deu o primeiro passo'],
        narrative: ['rompeu em', 'desencadeou', 'lançou-se a'],
        antonyms: ['terminou', 'encerrou', 'parou', 'cessou'],
    },
    começar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Dar início ou origem a algo.',
        lemma: 'começar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['iniciar', 'principiar', 'abrir', 'inaugurar', 'partir'],
        formal: ['encetar', 'instaurar', 'empreender', 'estrear'],
        simple: ['dar início', 'entrar em'],
        narrative: ['desencadear', 'dar a largada'],
        antonyms: ['terminar', 'encerrar', 'cessar', 'concluir'],
    },
    terminou: {
        grammarClass: 'Verbo (terminar · pretérito)',
        definition: 'Chegar ao fim; concluir ou encerrar algo.',
        lemma: 'terminar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['concluiu', 'encerrou', 'finalizou', 'acabou', 'completou'],
        formal: ['ultimou', 'consumou', 'arrematou', 'findou'],
        simple: ['acabou', 'fechou', 'parou'],
        narrative: ['selou', 'pôs ponto final', 'extinguiu-se'],
        antonyms: ['começou', 'iniciou', 'abriu'],
    },
    terminar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Chegar ao termo; finalizar ou concluir algo.',
        lemma: 'terminar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['concluir', 'encerrar', 'finalizar', 'acabar', 'completar'],
        formal: ['ultimar', 'consumar', 'arrematar', 'findar'],
        simple: ['acabar', 'fechar', 'parar'],
        narrative: ['selar', 'pôr fim', 'extinguir'],
        antonyms: ['começar', 'iniciar', 'abrir'],
    },
    entrou: {
        grammarClass: 'Verbo (entrar · pretérito)',
        definition: 'Passar do exterior para o interior de um lugar.',
        lemma: 'entrar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['adentrou', 'ingressou', 'penetrou', 'invadiu'],
        formal: ['adentrou', 'transpôs o limiar', 'acessou'],
        simple: ['passou para dentro', 'chegou'],
        narrative: ['deslizou para dentro', 'mergulhou no recinto', 'rompeu pela entrada'],
        antonyms: ['saiu', 'retirou-se', 'partiu'],
    },
    entrar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Passar de fora para dentro; ingressar.',
        lemma: 'entrar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['adentrar', 'ingressar', 'penetrar', 'invadir', 'acessar'],
        formal: ['transpor o limiar', 'introduzir-se'],
        simple: ['chegar', 'passar para dentro'],
        narrative: ['mergulhar no recinto', 'cruzar a soleira'],
        antonyms: ['sair', 'partir', 'retirar'],
    },
    saiu: {
        grammarClass: 'Verbo (sair · pretérito)',
        definition: 'Passar do interior para o exterior; afastar-se ou partir.',
        lemma: 'sair',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['partiu', 'retirou-se', 'afastou-se', 'escapou'],
        formal: ['ausentou-se', 'evadiu-se', 'retirou-se'],
        simple: ['foi embora', 'deixou', 'sumiu'],
        narrative: ['desapareceu porta afora', 'escorregou para fora', 'virou as costas'],
        antonyms: ['entrou', 'permaneceu', 'ficou'],
    },
    sair: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Passar para fora; deixar um lugar ou partir.',
        lemma: 'sair',
        pos: 'verb',
        verbForm: 'inf',
        general: ['partir', 'deixar', 'retirar', 'afastar', 'escapar'],
        formal: ['ausentar-se', 'evadir-se', 'retirar-se'],
        simple: ['ir embora', 'sumir'],
        narrative: ['atravessar a porta', 'desaparecer na rua'],
        antonyms: ['entrar', 'permanecer', 'ficar'],
    },
    tentou: {
        grammarClass: 'Verbo (tentar · pretérito)',
        definition: 'Fazer esforço para conseguir ou realizar algo.',
        lemma: 'tentar',
        pos: 'verb',
        verbForm: 'pret3s',
        general: ['procurou', 'buscou', 'esforçou-se', 'arriscou', 'experimentou'],
        formal: ['diligenciou', 'intentou', 'ensaiou', 'empreendeu'],
        simple: ['testou', 'quis', 'buscou'],
        narrative: ['forçou-se a', 'lutou para', 'arriscou-se a'],
        antonyms: ['desistiu', 'renunciou', 'abandonou'],
    },
    tentar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Empregar esforço ou ensaiar uma ação para alcançar um resultado.',
        lemma: 'tentar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['procurar', 'buscar', 'arriscar', 'experimentar', 'testar'],
        formal: ['diligenciar', 'intentar', 'ensaiar', 'empreender'],
        simple: ['experimentar', 'buscar', 'querer'],
        narrative: ['lutar para', 'investir forças em'],
        antonyms: ['desistir', 'renunciar', 'abandonar'],
    },
    parar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Cessar o movimento ou a ação; deter-se.',
        lemma: 'parar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['deter', 'cessar', 'interromper', 'estacar', 'pausar'],
        formal: ['suspender', 'sobrestar', 'estancar', 'imobilizar'],
        simple: ['ficar parado', 'dar um tempo', 'acabar'],
        narrative: ['estacar de súbito', 'congelar no lugar'],
        antonyms: ['continuar', 'prosseguir', 'avançar'],
    },
    continuar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Prosseguir numa ação, trajetória ou estado sem interrupção.',
        lemma: 'continuar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['prosseguir', 'seguir', 'persistir', 'manter', 'avançar'],
        formal: ['perseverar', 'prolongar', 'perpetuar'],
        simple: ['ir em frente', 'não parar', 'seguir'],
        narrative: ['levar adiante', 'seguir o curso'],
        antonyms: ['parar', 'interromper', 'desistir'],
    },
    voltar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Regressar ao ponto de partida ou retomar algo anterior.',
        lemma: 'voltar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['retornar', 'regressar', 'reaparecer', 'tornar', 'retomar'],
        formal: ['retroceder', 'reverter', 'restituir-se'],
        simple: ['vir de volta', 'tornar', 'chegar de novo'],
        narrative: ['refazer os passos', 'tornar ao lar'],
        antonyms: ['partir', 'avançar', 'afastar'],
    },
    chegar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Alcançar o destino ou momento esperado.',
        lemma: 'chegar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['alcançar', 'atingir', 'aportar', 'comparecer', 'surgir'],
        formal: ['aceder', 'alcançar o termo', 'apresentar-se'],
        simple: ['aparecer', 'vir', 'entrar'],
        narrative: ['despontar no limiar', 'alcançar o destino'],
        antonyms: ['partir', 'sair', 'afastar'],
    },
    partir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Sair de um lugar para ir a outro; ou dividir em partes.',
        lemma: 'partir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['sair', 'zarpar', 'embarcar', 'afastar', 'seguir'],
        formal: ['ausentar-se', 'retirar-se', 'empreender viagem'],
        simple: ['ir embora', 'deixar', 'sair'],
        narrative: ['deixar para trás', 'tomar a estrada'],
        antonyms: ['chegar', 'ficar', 'permanecer'],
    },
    ficar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Permanecer em um lugar, estado ou condição.',
        lemma: 'ficar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['permanecer', 'continuar', 'restar', 'manter', 'residir'],
        formal: ['subsistir', 'perdurar', 'estacionar'],
        simple: ['não sair', 'estar', 'esperar'],
        narrative: ['fincar pé', 'permanecer imóvel'],
        antonyms: ['partir', 'sair', 'desaparecer'],
    },
    abrir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Descerrar, destampar, iniciar ou tornar acessível.',
        lemma: 'abrir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['descerrar', 'destravar', 'romper', 'iniciar', 'escancarar'],
        formal: ['inaugurar', 'franquear', 'desvelar'],
        simple: ['destampar', 'soltar', 'começar'],
        narrative: ['empurrar as folhas da porta', 'rasgar caminho'],
        antonyms: ['fechar', 'trancar', 'encerrar'],
    },
    fechar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Vedar abertura, concluir ou encerrar.',
        lemma: 'fechar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['trancar', 'cerrar', 'encerrar', 'vedar', 'selar'],
        formal: ['obstruir', 'concluir', 'consolidar'],
        simple: ['bater a porta', 'tampar', 'acabar'],
        narrative: ['cerrar com força', 'selar em silêncio'],
        antonyms: ['abrir', 'escancarar', 'descerrar'],
    },
    pegar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Tomar nas mãos; apanhar ou segurar algo.',
        lemma: 'pegar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['apanhar', 'segurar', 'agarrar', 'tomar', 'capturar'],
        formal: ['apreender', 'recolher', 'empunhar'],
        simple: ['catar', 'segurar', 'levar'],
        narrative: ['prender entre os dedos', 'empunhar com firmeza'],
        antonyms: ['soltar', 'largar', 'deixar'],
    },
    segurar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Manter preso com firmeza; apoiar ou conter.',
        lemma: 'segurar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['agarrar', 'amparar', 'conter', 'reter', 'apoiar'],
        formal: ['sustentar', 'empunhar', 'imobilizar'],
        simple: ['pegar firme', 'manter', 'parar'],
        narrative: ['apertar entre as mãos', 'cravar os dedos'],
        antonyms: ['soltar', 'largar', 'liberar'],
    },
    soltar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Deixar livre; desprender ou largar o que estava seguro.',
        lemma: 'soltar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['largar', 'liberar', 'desprender', 'desatar', 'relaxar'],
        formal: ['emancipar', 'desvencilhar', 'afrouxar'],
        simple: ['deixar ir', 'abrir a mão'],
        narrative: ['abrir os dedos', 'deixar escapar'],
        antonyms: ['segurar', 'prender', 'agarrar'],
    },
    cair: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Deslocar-se para baixo pela gravidade; tombar ou decair.',
        lemma: 'cair',
        pos: 'verb',
        verbForm: 'inf',
        general: ['tombar', 'desabar', 'despencar', 'escorregar', 'decair'],
        formal: ['ruir', 'sucumbir', 'precipitar-se'],
        simple: ['ir ao chão', 'tropeçar', 'abaixar'],
        narrative: ['desabar sem forças', 'ir de encontro ao chão'],
        antonyms: ['levantar', 'erguer', 'subir'],
    },
    levantar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Erguer para cima; pôr de pé.',
        lemma: 'levantar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['erguer', 'elevar', 'alçar', 'içar', 'reerguer'],
        formal: ['soerguer', 'enaltecer', 'edificar'],
        simple: ['pôr de pé', 'subir', 'acordar'],
        narrative: ['erguer o corpo', 'aprumar os ombros'],
        antonyms: ['cair', 'abaixar', 'deitar'],
    },
    esperar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Aguardar a chegada ou ocorrência de algo; ter esperança.',
        lemma: 'esperar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['aguardar', 'contar', 'confiar', 'prever', 'vigiar'],
        formal: ['expectar', 'aguardar pacientemente', 'acreditar'],
        simple: ['ficar esperando', 'ter calma'],
        narrative: ['contar os segundos', 'montar guarda'],
        antonyms: ['desistir', 'precipitar', 'partir'],
    },
    procurar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Tentar encontrar algo ou alguém; buscar com empenho.',
        lemma: 'procurar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['buscar', 'investigar', 'vasculhar', 'rastrear', 'tentar'],
        formal: ['perscrutar', 'averiguar', 'indagar', 'diligenciar'],
        simple: ['catar', 'olhar por aí', 'tentar achar'],
        narrative: ['varrer o terreno com os olhos', 'seguir o rastro'],
        antonyms: ['encontrar', 'ignorar', 'abandonar'],
    },
    encontrar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Achar o que procurava ou deparar-se com algo ou alguém.',
        lemma: 'encontrar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['achar', 'descobrir', 'deparar', 'localizar', 'reencontrar'],
        formal: ['identificar', 'avistar', 'divisar'],
        simple: ['achar', 'dar de cara com'],
        narrative: ['cruzar o caminho de', 'tropeçar em'],
        antonyms: ['perder', 'procurar', 'ignorar'],
    },
    descobrir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Revelar o que estava oculto ou tomar conhecimento de algo novo.',
        lemma: 'descobrir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['revelar', 'desvendar', 'encontrar', 'averiguar', 'perceber'],
        formal: ['desvelar', 'deslindar', 'apurar'],
        simple: ['achar', 'ficar sabendo'],
        narrative: ['rasgar o véu', 'trazer à luz'],
        antonyms: ['esconder', 'ocultar', 'encobrir'],
    },
    esconder: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ocultar da vista ou do conhecimento alheio.',
        lemma: 'esconder',
        pos: 'verb',
        verbForm: 'inf',
        general: ['ocultar', 'disfarçar', 'encobrir', 'camuflar', 'guardar'],
        formal: ['dissimular', 'sonegar', 'velar'],
        simple: ['tapar', 'sumir com', 'não mostrar'],
        narrative: ['enterrar nas sombras', 'cobrir com silêncio'],
        antonyms: ['mostrar', 'revelar', 'descobrir'],
    },
    mostrar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Tornar visível ou manifesto; exibir ou demonstrar.',
        lemma: 'mostrar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['exibir', 'revelar', 'apresentar', 'demonstrar', 'expor'],
        formal: ['patentear', 'evidenciar', 'ostentar'],
        simple: ['apontar', 'deixar ver'],
        narrative: ['trazer à tona', 'escancarar diante dos olhos'],
        antonyms: ['esconder', 'ocultar', 'dissimular'],
    },
    ver: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Perceber pela visão; notar ou compreender.',
        lemma: 'ver',
        pos: 'verb',
        verbForm: 'inf',
        general: ['enxergar', 'avistar', 'observar', 'notar', 'olhar'],
        formal: ['divisar', 'vislumbrar', 'contemplar', 'presenciar'],
        simple: ['olhar', 'dar uma olhada', 'reparar'],
        narrative: ['distinguir na penumbra', 'captar com os olhos'],
        antonyms: ['ignorar', 'cegar', 'desviar'],
    },
    ouvir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Perceber sons pelo sentido da audição; escutar.',
        lemma: 'ouvir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['escutar', 'atender', 'perceber', 'auscultar'],
        formal: ['dar ouvidos', 'prestar atenção', 'acolher'],
        simple: ['prestar atenção', 'escutar'],
        narrative: ['captar o rumor', 'aguçar os ouvidos'],
        antonyms: ['ensurdecer', 'ignorar', 'calar'],
    },
    ajudar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Prestar auxílio, apoio ou colaboração.',
        lemma: 'ajudar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['auxiliar', 'apoiar', 'amparar', 'socorrer', 'colaborar'],
        formal: ['assistir', 'coadjuvar', 'favorecer', 'subsidiar'],
        simple: ['dar uma mão', 'dar força'],
        narrative: ['estender a mão', 'acudir na hora crítica'],
        antonyms: ['prejudicar', 'atrapalhar', 'abandonar'],
    },
    proteger: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Defender de perigos, danos ou ameaças.',
        lemma: 'proteger',
        pos: 'verb',
        verbForm: 'inf',
        general: ['defender', 'guardar', 'abrigar', 'resguardar', 'amparar'],
        formal: ['salvaguardar', 'tutelar', 'escudar', 'preservar'],
        simple: ['cuidar', 'cobrir', 'ajudar'],
        narrative: ['servir de escudo', 'velar pelo destino de'],
        antonyms: ['atacar', 'expor', 'abandonar'],
    },
    atacar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Investir contra alguém ou algo com força ou hostilidade.',
        lemma: 'atacar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['investir', 'agredir', 'golpear', 'assaltar', 'combater'],
        formal: ['arremeter', 'hostilizar', 'acometer'],
        simple: ['bater', 'ir para cima', 'avançar'],
        narrative: ['lançar-se como lâmina', 'desferir o golpe'],
        antonyms: ['defender', 'proteger', 'recuar'],
    },
    lutar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Combater, batalhar ou esforçar-se intensamente.',
        lemma: 'lutar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['combater', 'batalhar', 'duelar', 'enfrentar', 'resistir'],
        formal: ['pugnar', 'pelejar', 'contender', 'degladiar'],
        simple: ['brigar', 'disputar', 'tentar forte'],
        narrative: ['cruzar lâminas', 'resistir até o fim'],
        antonyms: ['render', 'desistir', 'pacificar'],
    },
    decidir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Tomar resolução; escolher um rumo ou solucionar.',
        lemma: 'decidir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['resolver', 'escolher', 'determinar', 'definir', 'optar'],
        formal: ['deliberar', 'arbitrar', 'sentenciar'],
        simple: ['bater o martelo', 'escolher'],
        narrative: ['traçar o destino', 'assumir a escolha'],
        antonyms: ['hesitar', 'duvidar', 'adiar'],
    },
    mudar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Alterar forma, estado, posição ou direção.',
        lemma: 'mudar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['alterar', 'transformar', 'trocar', 'converter', 'modificar'],
        formal: ['transmutar', 'reformar', 'subverter'],
        simple: ['virar', 'trocar'],
        narrative: ['virar a página', 'reinventar'],
        antonyms: ['manter', 'conservar', 'permanecer'],
    },
    criar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Dar existência, inventar ou elaborar algo novo.',
        lemma: 'criar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['produzir', 'inventar', 'gerar', 'conceber', 'construir'],
        formal: ['engendrar', 'forjar', 'elaborar', 'instituir'],
        simple: ['fazer', 'montar'],
        narrative: ['dar forma', 'soprar vida'],
        antonyms: ['destruir', 'extinguir', 'demolir'],
    },
    destruir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Arruinar, desfazer ou reduzir a nada.',
        lemma: 'destruir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['arruinar', 'devastar', 'demolir', 'arrasarr', 'exterminar'],
        formal: ['aniquilar', 'obliterar', 'dizimar'],
        simple: ['quebrar', 'acabar com'],
        narrative: ['reduzir a cinzas', 'desfazer em pó'],
        antonyms: ['criar', 'construir', 'preservar'],
    },
    amar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter grande afeição, devoção ou amor por alguém ou algo.',
        lemma: 'amar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['adorar', 'estimar', 'querer', 'apreciar', 'idolatrar'],
        formal: ['venerar', 'cultuar', 'zelar'],
        simple: ['gostar muito', 'ter carinho'],
        narrative: ['entregar o coração', 'cultivar afeto'],
        antonyms: ['odiar', 'detestar', 'desprezar'],
    },
    odiar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Sentir aversão profunda ou rancor intenso.',
        lemma: 'odiar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['detestar', 'abominar', 'desprezar', 'repudiar'],
        formal: ['execrar', 'abjurar', 'repugnar'],
        simple: ['não suportar', 'ter raiva'],
        narrative: ['nutrir rancor por', 'amaldiçoar em silêncio'],
        antonyms: ['amar', 'adorar', 'estimar'],
    },
    temer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Sentir medo, receio ou apreensão.',
        lemma: 'temer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['recear', 'assustar', 'hesitar', 'apavorar'],
        formal: ['recear vivamente', 'apreender'],
        simple: ['ter medo', 'ficar com receio'],
        narrative: ['sentir o sangue gelar diante de', 'tremer diante de'],
        antonyms: ['ousar', 'enfrentar', 'confiar'],
    },
    acreditar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter por verdadeiro; depositar fé ou confiança.',
        lemma: 'acreditar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['crer', 'confiar', 'aceitar', 'supor'],
        formal: ['dar crédito', 'subscrever', 'professar'],
        simple: ['achar verdade', 'botar fé'],
        narrative: ['agarrar-se à certeza', 'entregar confiança'],
        antonyms: ['duvidar', 'desconfiar', 'negar'],
    },
    duvidar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter incerteza ou desconfiança quanto à veracidade de algo.',
        lemma: 'duvidar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['desconfiar', 'hesitar', 'questionar', 'suspeitar'],
        formal: ['contestar', 'ceticizar', 'vacilar'],
        simple: ['não ter certeza', 'achar estranho'],
        narrative: ['sentir a pulga atrás da orelha', 'questionar em silêncio'],
        antonyms: ['acreditar', 'confiar', 'crer'],
    },
    // === ADJETIVOS ===
    rápido: {
        grammarClass: 'Adjetivo / Advérbio',
        definition: 'Que se move ou ocorre com grande velocidade ou brevidade.',
        lemma: 'rápido',
        pos: 'adj',
        general: ['veloz', 'ágil', 'ligeiro', 'célere', 'breve'],
        formal: ['célere', 'expedito', 'presto', 'vertiginoso'],
        simple: ['depressa', 'logo', 'curto'],
        narrative: ['fulminante', 'instantâneo', 'brusco', 'relampejante'],
        antonyms: ['lento', 'vagaroso', 'demorado', 'pausado'],
    },
    lento: {
        grammarClass: 'Adjetivo',
        definition: 'Que se desloca ou acontece devagar, com pouca velocidade.',
        lemma: 'lento',
        pos: 'adj',
        general: ['vagaroso', 'demorado', 'pausado', 'moroso', 'tardio'],
        formal: ['moroso', 'lerdo', 'arrastado', 'cadenciado'],
        simple: ['devagar', 'demorado', 'calmo'],
        narrative: ['arrastado', 'preguiçoso', 'pesado', 'cadenciado'],
        antonyms: ['rápido', 'veloz', 'ágil', 'ligeiro'],
    },
    grande: {
        grammarClass: 'Adjetivo',
        definition: 'De dimensões, intensidade ou importância acima do comum.',
        lemma: 'grande',
        pos: 'adj',
        general: ['enorme', 'imenso', 'amplo', 'vasto', 'extenso'],
        formal: ['monumental', 'colossal', 'magno', 'grandioso'],
        simple: ['enorme', 'largo', 'comprido'],
        narrative: ['imponente', 'descomunal', 'gigantesco', 'soberbo'],
        antonyms: ['pequeno', 'diminuto', 'ínfimo', 'modesto'],
    },
    pequeno: {
        grammarClass: 'Adjetivo',
        definition: 'De tamanho, quantidade ou extensão reduzida.',
        lemma: 'pequeno',
        pos: 'adj',
        general: ['diminuto', 'reduzido', 'curto', 'modesto', 'miúdo'],
        formal: ['exíguo', 'ínfimo', 'parco', 'sucinto'],
        simple: ['miúdo', 'curto', 'estreito'],
        narrative: ['frágil', 'compacto', 'esguio', 'discreto'],
        antonyms: ['grande', 'imenso', 'vasto', 'enorme'],
    },
    escuro: {
        grammarClass: 'Adjetivo / Substantivo',
        definition: 'Privado de luz ou claridade; sombrio, obscuro.',
        lemma: 'escuro',
        pos: 'adj',
        general: ['sombrio', 'tenebroso', 'negro', 'turvo', 'opaco'],
        formal: ['obscuro', 'lúgubre', 'tétrico', 'opaco'],
        simple: ['preto', 'fechado', 'sem luz'],
        narrative: ['noturno', 'enegrecido', 'velado', 'mergulhado em sombras'],
        antonyms: ['claro', 'luminoso', 'iluminado', 'radiante'],
    },
    claro: {
        grammarClass: 'Adjetivo / Advérbio',
        definition: 'Dotado de luz ou brilho; fácil de compreender; evidente.',
        lemma: 'claro',
        pos: 'adj',
        general: ['luminoso', 'nítido', 'evidente', 'límpido', 'transparente'],
        formal: ['diáfano', 'manifesto', 'patente', 'translúcido'],
        simple: ['iluminado', 'óbvio', 'fácil de ver'],
        narrative: ['radiante', 'cristalino', 'alvorado', 'banhado de luz'],
        antonyms: ['escuro', 'obscuro', 'confuso', 'turvo'],
    },
    triste: {
        grammarClass: 'Adjetivo',
        definition: 'Tomado de tristeza, melancolia ou pesar.',
        lemma: 'triste',
        pos: 'adj',
        general: ['melancólico', 'abatido', 'desolado', 'cabisbaixo', 'entristecido'],
        formal: ['consternado', 'macambúzio', 'pesaroso', 'soturno'],
        simple: ['chateado', 'desanimado', 'pra baixo'],
        narrative: ['sombrio', 'amargurado', 'carregado de pesar'],
        antonyms: ['feliz', 'alegre', 'contente', 'radiante'],
    },
    melancólico: {
        grammarClass: 'Adjetivo',
        definition: 'Dominado por tristeza suave, nostalgia ou desalento.',
        lemma: 'melancólico',
        pos: 'adj',
        general: ['triste', 'abatido', 'desolado', 'nostálgico', 'entristecido'],
        formal: ['pesaroso', 'soturno', 'consternado', 'lânguido'],
        simple: ['desanimado', 'cabisbaixo', 'sentido'],
        narrative: ['sombrio', 'tocado pela saudade', 'mergulhado em pesar'],
        antonyms: ['alegre', 'feliz', 'radiante', 'eufórico'],
    },
    feliz: {
        grammarClass: 'Adjetivo',
        definition: 'Que sente alegria, satisfação ou bem-estar.',
        lemma: 'feliz',
        pos: 'adj',
        general: ['alegre', 'contente', 'satisfeito', 'radiante', 'animado'],
        formal: ['jubiloso', 'ditoso', 'venturoso', 'afortunado'],
        simple: ['alegre', 'contente', 'de bem'],
        narrative: ['exultante', 'leve', 'iluminado por dentro'],
        antonyms: ['triste', 'infeliz', 'abatido', 'melancólico'],
    },
    bonito: {
        grammarClass: 'Adjetivo',
        definition: 'Que agrada aos sentidos ou desperta admiração estética.',
        lemma: 'bonito',
        pos: 'adj',
        general: ['belo', 'lindo', 'formoso', 'atraente', 'elegante'],
        formal: ['primoroso', 'esplêndido', 'sublime', 'harmonioso'],
        simple: ['lindo', 'legal', 'agradável'],
        narrative: ['deslumbrante', 'cativante', 'radiante', 'gracioso'],
        antonyms: ['feio', 'grotesco', 'horrendo', 'desagradável'],
    },
    belo: {
        grammarClass: 'Adjetivo',
        definition: 'Dotado de beleza, harmonia e encanto.',
        lemma: 'belo',
        pos: 'adj',
        general: ['bonito', 'lindo', 'formoso', 'encantador', 'elegante'],
        formal: ['esplêndido', 'sublime', 'primoroso', 'magnífico'],
        simple: ['lindo', 'bonito', 'vistoso'],
        narrative: ['deslumbrante', 'fascinante', 'luminoso'],
        antonyms: ['feio', 'horrendo', 'grotesco'],
    },
    feio: {
        grammarClass: 'Adjetivo',
        definition: 'Que desagrada à vista; destituído de beleza ou harmonia.',
        lemma: 'feio',
        pos: 'adj',
        general: ['horrendo', 'grotesco', 'desagradável', 'repugnante', 'disforme'],
        formal: ['hediondo', 'deforme', 'esdrúxulo', 'repulsivo'],
        simple: ['horrível', 'estranho', 'malfeito'],
        narrative: ['retorcido', 'sombrio', 'repelente', 'desfigurado'],
        antonyms: ['bonito', 'belo', 'formoso', 'elegante'],
    },
    estranho: {
        grammarClass: 'Adjetivo',
        definition: 'Incomum, singular ou que causa estranheza.',
        lemma: 'estranho',
        pos: 'adj',
        general: ['incomum', 'curioso', 'peculiar', 'bizarro', 'esquisito'],
        formal: ['insólito', 'anômalo', 'inabitual', 'enigmático'],
        simple: ['esquisito', 'diferente', 'raro'],
        narrative: ['inquietante', 'sinistro', 'misterioso', 'desconcertante'],
        antonyms: ['comum', 'familiar', 'habitual', 'ordinário'],
    },
    frio: {
        grammarClass: 'Adjetivo / Substantivo',
        definition: 'De baixa temperatura; distante ou sem emoção.',
        lemma: 'frio',
        pos: 'adj',
        general: ['gelado', 'gélido', 'glacial', 'frígido', 'distante'],
        formal: ['glacial', 'ártico', 'impassível', 'austero'],
        simple: ['gelado', 'fresco', 'duro'],
        narrative: ['cortante', 'impassível', 'indiferente'],
        antonyms: ['quente', 'caloroso', 'ardente', 'acolhedor'],
    },
    quente: {
        grammarClass: 'Adjetivo',
        definition: 'De temperatura elevada; ardente, caloroso ou intenso.',
        lemma: 'quente',
        pos: 'adj',
        general: ['caloroso', 'ardente', 'escaldante', 'morno', 'abrasador'],
        formal: ['tórrido', 'fervente', 'incandescente', 'cálido'],
        simple: ['fervendo', 'abafado', 'aquecido'],
        narrative: ['abrasador', 'febril', 'pulsante de calor'],
        antonyms: ['frio', 'gelado', 'gélido', 'fresco'],
    },
    forte: {
        grammarClass: 'Adjetivo',
        definition: 'Dotado de grande força física, intensidade ou resistência.',
        lemma: 'forte',
        pos: 'adj',
        general: ['intenso', 'poderoso', 'robusto', 'vigoroso', 'firme'],
        formal: ['pujante', 'potente', 'veemente', 'inabalável'],
        simple: ['duro', 'firme', 'pesado'],
        narrative: ['avassalador', 'implacável', 'maciço', 'contundente'],
        antonyms: ['fraco', 'frágil', 'tênue', 'débil'],
    },
    fraco: {
        grammarClass: 'Adjetivo',
        definition: 'Com pouca força, energia, intensidade ou resistência.',
        lemma: 'fraco',
        pos: 'adj',
        general: ['frágil', 'débil', 'tênue', 'abatido', 'debilitado'],
        formal: ['exangue', 'enfraquecido', 'lânguido', 'impotente'],
        simple: ['mole', 'sem força', 'cansado'],
        narrative: ['vacilante', 'quebradiço', 'esvaído', 'pálido'],
        antonyms: ['forte', 'robusto', 'vigoroso', 'firme'],
    },
    antigo: {
        grammarClass: 'Adjetivo',
        definition: 'Que existe há muito tempo; pertencente a época passada.',
        lemma: 'antigo',
        pos: 'adj',
        general: ['velho', 'ancestral', 'remoto', 'arcaico', 'vetusto'],
        formal: ['imemorial', 'prisco', 'secular', 'milenar'],
        simple: ['velho', 'passado', 'de muito tempo'],
        narrative: ['ancestral', 'gasto pelo tempo', 'esquecido pelas eras'],
        antonyms: ['novo', 'moderno', 'recente', 'atual'],
    },
    velho: {
        grammarClass: 'Adjetivo / Substantivo',
        definition: 'Que tem muitos anos ou longa existência; desgastado pelo uso.',
        lemma: 'velho',
        pos: 'adj',
        general: ['antigo', 'idoso', 'ancião', 'gasto', 'arcaico'],
        formal: ['vetusto', 'longevo', 'senil', 'venerável'],
        simple: ['usado', 'antigo', 'de idade'],
        narrative: ['marcado pelo tempo', 'desbotado pelos anos'],
        antonyms: ['novo', 'jovem', 'recente', 'moderno'],
    },
    novo: {
        grammarClass: 'Adjetivo',
        definition: 'Recente, recém-criado ou ainda não usado.',
        lemma: 'novo',
        pos: 'adj',
        general: ['recente', 'inédito', 'moderno', 'fresco', 'original'],
        formal: ['novíssimo', 'contemporâneo', 'inaugural', 'hodierno'],
        simple: ['recente', 'zero', 'atual'],
        narrative: ['intocado', 'recém-nascido', 'desconhecido'],
        antonyms: ['antigo', 'velho', 'gasto', 'ultrapassado'],
    },
    jovem: {
        grammarClass: 'Adjetivo / Substantivo',
        definition: 'Que está na juventude; de pouca idade.',
        lemma: 'jovem',
        pos: 'adj',
        general: ['moço', 'juvenil', 'imaturo', 'recente', 'viçoso'],
        formal: ['adolescente', 'pubescente', 'inexperiente'],
        simple: ['novo', 'garoto', 'rapaz'],
        narrative: ['de sangue quente', 'ainda verde', 'cheio de vigor'],
        antonyms: ['velho', 'idoso', 'ancião', 'antigo'],
    },
    cansado: {
        grammarClass: 'Adjetivo',
        definition: 'Acometido de fadiga física ou mental.',
        lemma: 'cansado',
        pos: 'adj',
        general: ['exausto', 'fatigado', 'esgotado', 'abatido', 'extenuado'],
        formal: ['prostrado', 'depauperado', 'consumido', 'alquebrado'],
        simple: ['moído', 'acabado', 'sem energia'],
        narrative: ['drenado', 'de ombros caídos', 'no limite das forças'],
        antonyms: ['descansado', 'disposto', 'revigorado', 'energizado'],
    },
    importante: {
        grammarClass: 'Adjetivo',
        definition: 'Que possui grande valor, relevância ou consequência.',
        lemma: 'importante',
        pos: 'adj',
        general: ['essencial', 'relevante', 'crucial', 'decisivo', 'fundamental'],
        formal: ['preponderante', 'primordial', 'imprescindível', 'substancial'],
        simple: ['sério', 'valioso', 'necessário'],
        narrative: ['vital', 'determinante', 'de peso'],
        antonyms: ['irrelevante', 'trivial', 'secundário', 'insignificante'],
    },
    difícil: {
        grammarClass: 'Adjetivo',
        definition: 'Que exige grande esforço, habilidade ou atenção; complexo.',
        lemma: 'difícil',
        pos: 'adj',
        general: ['árduo', 'complexo', 'complicado', 'trabalhoso', 'penoso'],
        formal: ['intrincado', 'oneroso', 'espinhoso', 'laborioso'],
        simple: ['duro', 'puxado', 'complicado'],
        narrative: ['implacável', 'desafiador', 'tortuoso'],
        antonyms: ['fácil', 'simples', 'acessível', 'tranquilo'],
    },
    fácil: {
        grammarClass: 'Adjetivo',
        definition: 'Que se faz ou compreende sem esforço ou dificuldade.',
        lemma: 'fácil',
        pos: 'adj',
        general: ['simples', 'acessível', 'descomplicado', 'elementar', 'tranquilo'],
        formal: ['singelo', 'exequível', 'palpável', 'trivial'],
        simple: ['simples', 'leve', 'direto'],
        narrative: ['natural', 'fluido', 'sem resistência'],
        antonyms: ['difícil', 'árduo', 'complexo', 'complicado'],
    },
    bom: {
        grammarClass: 'Adjetivo',
        definition: 'Que possui qualidades positivas, adequadas ou agradáveis.',
        lemma: 'bom',
        pos: 'adj',
        general: ['ótimo', 'excelente', 'agradável', 'benéfico', 'virtuoso'],
        formal: ['excelso', 'benemérito', 'louvável', 'probo'],
        simple: ['legal', 'bacana', 'bom de verdade'],
        narrative: ['generoso', 'luminoso', 'reconfortante'],
        antonyms: ['mau', 'ruim', 'péssimo', 'maléfico'],
    },
    ruim: {
        grammarClass: 'Adjetivo',
        definition: 'De má qualidade; desagradável ou prejudicial.',
        lemma: 'ruim',
        pos: 'adj',
        general: ['mau', 'péssimo', 'horrível', 'precário', 'nocivo'],
        formal: ['nefasto', 'deplorável', 'pernicioso', 'medíocre'],
        simple: ['chato', 'fraco', 'malfeito'],
        narrative: ['amargo', 'áspero', 'desalentador'],
        antonyms: ['bom', 'ótimo', 'excelente'],
    },
    calmo: {
        grammarClass: 'Adjetivo',
        definition: 'Tranquilo, sereno, sem agitação ou perturbação.',
        lemma: 'calmo',
        pos: 'adj',
        general: ['tranquilo', 'sereno', 'pacífico', 'plácido', 'sossegado'],
        formal: ['imperturbável', 'fleumático', 'equânime'],
        simple: ['quieto', 'de boa', 'relaxado'],
        narrative: ['parado como água funda', 'inalterado'],
        antonyms: ['agitado', 'nervoso', 'furioso', 'turbulento'],
    },
    nervoso: {
        grammarClass: 'Adjetivo',
        definition: 'Tomado de inquietação, irritação ou tensão.',
        lemma: 'nervoso',
        pos: 'adj',
        general: ['tenso', 'ansioso', 'agitado', 'inquieto', 'irritado'],
        formal: ['exaltado', 'sobressaltado', 'irrequieto'],
        simple: ['estressado', 'pilhado', 'sem calma'],
        narrative: ['com os nervos à flor da pele', 'trêmulo'],
        antonyms: ['calmo', 'sereno', 'tranquilo', 'plácido'],
    },
    furioso: {
        grammarClass: 'Adjetivo',
        definition: 'Dominado por fúria, cólera ou ira extrema.',
        lemma: 'furioso',
        pos: 'adj',
        general: ['irado', 'enfurecido', 'colérico', 'indignado', 'raivoso'],
        formal: ['exasperado', 'veemente', 'enraivecido'],
        simple: ['bravo', 'com raiva', 'explodindo'],
        narrative: ['incandescente de cólera', 'fervendo de ira'],
        antonyms: ['calmo', 'sereno', 'pacífico', 'brando'],
    },
    assustado: {
        grammarClass: 'Adjetivo',
        definition: 'Tomado de susto, medo ou sobressalto.',
        lemma: 'assustado',
        pos: 'adj',
        general: ['amedrontado', 'aterrorizado', 'apavorado', 'espantado', 'receoso'],
        formal: ['sobressaltado', 'atemorizado', 'consternado'],
        simple: ['com medo', 'tenso', 'arisco'],
        narrative: ['paralisado pelo pavor', 'de olhos arregalados'],
        antonyms: ['corajoso', 'destemido', 'tranquilo', 'sereno'],
    },
    sombrio: {
        grammarClass: 'Adjetivo',
        definition: 'Coberto de sombra; escuro, triste ou ameaçador.',
        lemma: 'sombrio',
        pos: 'adj',
        general: ['escuro', 'tenebroso', 'sinistro', 'melancólico', 'fechado'],
        formal: ['lúgubre', 'tétrico', 'soturno', 'funesto'],
        simple: ['escuro', 'triste', 'pesado'],
        narrative: ['ameaçador', 'tomado por penumbra', 'sinistro'],
        antonyms: ['luminoso', 'alegre', 'radiante', 'claro'],
    },
    silencioso: {
        grammarClass: 'Adjetivo',
        definition: 'Que não produz ruído; quieto ou reservado.',
        lemma: 'silencioso',
        pos: 'adj',
        general: ['quieto', 'mudo', 'calado', 'discreto', 'pacato'],
        formal: ['tácito', 'taciturno', 'silente'],
        simple: ['quietinho', 'sem barulho'],
        narrative: ['furtivo', 'leve como sombra'],
        antonyms: ['barulhento', 'ruidoso', 'estridente'],
    },
    perigoso: {
        grammarClass: 'Adjetivo',
        definition: 'Que oferece risco, ameaça ou possibilidade de dano.',
        lemma: 'perigoso',
        pos: 'adj',
        general: ['arriscado', 'ameaçador', 'letal', 'traiçoeiro', 'grave'],
        formal: ['temerário', 'pernicioso', 'funesto', 'insidioso'],
        simple: ['arriscado', 'tenso', 'complicado'],
        narrative: ['mortal', 'cortante como armadilha'],
        antonyms: ['seguro', 'inofensivo', 'protegido'],
    },
    seguro: {
        grammarClass: 'Adjetivo',
        definition: 'Livre de perigo; firme, confiante ou protegido.',
        lemma: 'seguro',
        pos: 'adj',
        general: ['protegido', 'confiante', 'firme', 'estável', 'convicto'],
        formal: ['inabalável', 'resguardado', 'indene'],
        simple: ['tranquilo', 'certo', 'salvo'],
        narrative: ['ancorado na certeza', 'a salvo'],
        antonyms: ['perigoso', 'arriscado', 'inseguro', 'hesitante'],
    },
    misterioso: {
        grammarClass: 'Adjetivo',
        definition: 'Envolto em mistério; difícil de explicar ou compreender.',
        lemma: 'misterioso',
        pos: 'adj',
        general: ['enigmático', 'oculto', 'secreto', 'estranho', 'indecifrável'],
        formal: ['arcano', 'insondável', 'hermético', 'inescrutável'],
        simple: ['escondido', 'curioso', 'sem explicação'],
        narrative: ['velado por segredos', 'inquietante'],
        antonyms: ['claro', 'evidente', 'óbvio', 'transparente'],
    },
    profundo: {
        grammarClass: 'Adjetivo',
        definition: 'De grande extensão vertical abaixo da superfície; intenso ou complexo.',
        lemma: 'profundo',
        pos: 'adj',
        general: ['fundo', 'intenso', 'denso', 'abissal', 'íntimo'],
        formal: ['insondável', 'penetrante', 'substancial', 'recôndito'],
        simple: ['bem fundo', 'forte', 'sério'],
        narrative: ['visceral', 'enraizado na alma'],
        antonyms: ['superficial', 'raso', 'leve', 'tênue'],
    },
    alto: {
        grammarClass: 'Adjetivo / Advérbio',
        definition: 'De grande elevação ou estatura; intenso em volume.',
        lemma: 'alto',
        pos: 'adj',
        general: ['elevado', 'grande', 'erguido', 'estridente', 'sonoro'],
        formal: ['excelsso', 'altivo', 'eminente', 'proeminente'],
        simple: ['comprido', 'forte', 'lá em cima'],
        narrative: ['imponente', 'vertiginoso'],
        antonyms: ['baixo', 'pequeno', 'curto', 'suave'],
    },
    baixo: {
        grammarClass: 'Adjetivo / Advérbio',
        definition: 'De pouca altura ou elevação; de volume reduzido ou discreto.',
        lemma: 'baixo',
        pos: 'adj',
        general: ['reduzido', 'pequeno', 'suave', 'discreto', 'humilde'],
        formal: ['exíguo', 'tênue', 'modesto', 'submisso'],
        simple: ['curto', 'baixinho', 'rente'],
        narrative: ['abafado', 'rente ao chão'],
        antonyms: ['alto', 'elevado', 'sonoro'],
    },
    longo: {
        grammarClass: 'Adjetivo',
        definition: 'De grande comprimento ou duração prolongada.',
        lemma: 'longo',
        pos: 'adj',
        general: ['extenso', 'comprido', 'demorado', 'prolongado', 'duradouro'],
        formal: ['dilatado', 'extensivo', 'interminável'],
        simple: ['grande', 'demorado', 'comprido'],
        narrative: ['infinito', 'que não tinha fim'],
        antonyms: ['curto', 'breve', 'rápido', 'sucinto'],
    },
    curto: {
        grammarClass: 'Adjetivo',
        definition: 'De pouca extensão ou breve duração.',
        lemma: 'curto',
        pos: 'adj',
        general: ['breve', 'rápido', 'reduzido', 'conciso', 'pequeno'],
        formal: ['sucinto', 'lacônico', 'efêmero', 'sumário'],
        simple: ['rapidinho', 'pequeno'],
        narrative: ['fugaz', 'cortante'],
        antonyms: ['longo', 'extenso', 'demorado'],
    },
    pesado: {
        grammarClass: 'Adjetivo',
        definition: 'De grande peso; difícil de suportar ou carregado de tensão.',
        lemma: 'pesado',
        pos: 'adj',
        general: ['denso', 'maciço', 'árduo', 'opressor', 'intenso'],
        formal: ['ponderoso', 'oneroso', 'gravoso'],
        simple: ['duro', 'difícil', 'carregado'],
        narrative: ['sufocante', 'esmagador'],
        antonyms: ['leve', 'suave', 'sutil', 'fácil'],
    },
    leve: {
        grammarClass: 'Adjetivo',
        definition: 'De pouco peso; suave, sutil ou fácil de suportar.',
        lemma: 'leve',
        pos: 'adj',
        general: ['suave', 'sutil', 'tênue', 'brando', 'ágil'],
        formal: ['tênue', 'etéreo', 'ligeiro', 'diáfano'],
        simple: ['fácil', 'macio', 'fino'],
        narrative: ['como pluma', 'quase imperceptível'],
        antonyms: ['pesado', 'denso', 'brusco', 'intenso'],
    },
    verdadeiro: {
        grammarClass: 'Adjetivo',
        definition: 'Conforme à verdade; autêntico, genuíno e real.',
        lemma: 'verdadeiro',
        pos: 'adj',
        general: ['autêntico', 'real', 'genuíno', 'sincero', 'legítimo'],
        formal: ['verídico', 'fidedigno', 'incontestável'],
        simple: ['certo', 'de verdade', 'real'],
        narrative: ['puro', 'sem máscaras'],
        antonyms: ['falso', 'mentiroso', 'ilusório', 'artificial'],
    },
    falso: {
        grammarClass: 'Adjetivo',
        definition: 'Contrário à verdade; fingido, enganoso ou artificial.',
        lemma: 'falso',
        pos: 'adj',
        general: ['mentiroso', 'fingido', 'enganoso', 'ilusório', 'artificial'],
        formal: ['falacioso', 'inverídico', 'apócrifo', 'dissimulado'],
        simple: ['inventado', 'de mentira'],
        narrative: ['mascarado', 'oco por dentro'],
        antonyms: ['verdadeiro', 'real', 'autêntico', 'sincero'],
    },
    vazio: {
        grammarClass: 'Adjetivo / Substantivo',
        definition: 'Que nada contém; desocupado ou sem sentido.',
        lemma: 'vazio',
        pos: 'adj',
        general: ['deserto', 'desocupado', 'oco', 'ermo', 'abandonado'],
        formal: ['vacante', 'despovoado', 'estéril'],
        simple: ['sem nada', 'livre', 'sozinho'],
        narrative: ['oco e silencioso', 'abandonado pelo tempo'],
        antonyms: ['cheio', 'lotado', 'repleto', 'ocupado'],
    },
    cheio: {
        grammarClass: 'Adjetivo',
        definition: 'Repleto, ocupado até o limite ou abundante.',
        lemma: 'cheio',
        pos: 'adj',
        general: ['repleto', 'lotado', 'completo', 'abundante', 'transbordante'],
        formal: ['pleno', 'saturado', 'copioso'],
        simple: ['tomado', 'até a borda'],
        narrative: ['pulsante', 'transbordando vida'],
        antonyms: ['vazio', 'deserto', 'oco', 'escasso'],
    },
    certo: {
        grammarClass: 'Adjetivo / Pronome',
        definition: 'Correto, exato, seguro ou determinado.',
        lemma: 'certo',
        pos: 'adj',
        general: ['correto', 'exato', 'preciso', 'seguro', 'verdadeiro'],
        formal: ['incontestável', 'preciso', 'indubitável'],
        simple: ['certinho', 'exato', 'ok'],
        narrative: ['inequívoco', 'firme'],
        antonyms: ['errado', 'incerto', 'duvidoso', 'falso'],
    },
    errado: {
        grammarClass: 'Adjetivo',
        definition: 'Incorreto, equivocado ou fora do padrão adequado.',
        lemma: 'errado',
        pos: 'adj',
        general: ['incorreto', 'equivocado', 'impreciso', 'falho', 'inadequado'],
        formal: ['errôneo', 'inexato', 'desacertado'],
        simple: ['fora do lugar', 'trocado'],
        narrative: ['fora de compasso', 'torto'],
        antonyms: ['certo', 'correto', 'exato', 'preciso'],
    },
    corajoso: {
        grammarClass: 'Adjetivo',
        definition: 'Que enfrenta o perigo ou o medo com firmeza e bravura.',
        lemma: 'corajoso',
        pos: 'adj',
        general: ['valente', 'bravo', 'destemido', 'ousado', 'audaz'],
        formal: ['intrépido', 'denodado', 'valoroso', 'arrojado'],
        simple: ['forte', 'sem medo'],
        narrative: ['de peito aberto', 'inabalável'],
        antonyms: ['covarde', 'medroso', 'receoso', 'tímido'],
    },
    // === SUBSTANTIVOS ===
    escuridão: {
        grammarClass: 'Substantivo feminino',
        definition: 'Ausência de luz ou claridade; ambiente tomado por trevas ou sombra.',
        lemma: 'escuridão',
        pos: 'noun',
        general: ['trevas', 'sombra', 'penumbra', 'breu', 'obscuridade'],
        formal: ['obscuridade', 'caligem', 'negrume', 'cerração'],
        simple: ['sombra', 'noite fechada', 'falta de luz'],
        narrative: ['véu de sombras', 'breu fechado', 'penumbra densa'],
        antonyms: ['luz', 'claridade', 'luminosidade', 'alva'],
    },
    luz: {
        grammarClass: 'Substantivo feminino',
        definition: 'Radiação que permite ver; claridade ou brilho.',
        lemma: 'luz',
        pos: 'noun',
        general: ['claridade', 'brilho', 'luminosidade', 'clarão', 'fulgor'],
        formal: ['resplendor', 'fulgência', 'irradiação', 'luminescência'],
        simple: ['brilho', 'dia', 'clarão'],
        narrative: ['fio dourado', 'fresta luminosa'],
        antonyms: ['escuridão', 'trevas', 'sombra', 'breu'],
    },
    sombra: {
        grammarClass: 'Substantivo feminino',
        definition: 'Área privada de luz direta; vulto ou obscuridade.',
        lemma: 'sombra',
        pos: 'noun',
        general: ['penumbra', 'escuridão', 'vulto', 'escuridão', 'abrigo'],
        formal: ['obscuridade', 'umbráculo', 'nublamento'],
        simple: ['escuro', 'vulto'],
        narrative: ['manto escuro', 'silhueta fugidia'],
        antonyms: ['luz', 'claridade', 'sol', 'brilho'],
    },
    medo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Sentimento de inquietação diante de perigo real ou imaginário.',
        lemma: 'medo',
        pos: 'noun',
        general: ['receio', 'temor', 'pavor', 'terror', 'susto'],
        formal: ['apreensão', 'pânico', 'sobressalto', 'intimidação'],
        simple: ['susto', 'receio', 'frio na barriga'],
        narrative: ['arrepio', 'angústia', 'aperto no peito', 'tensão gelada'],
        antonyms: ['coragem', 'ousadia', 'serenidade', 'destemor'],
    },
    coragem: {
        grammarClass: 'Substantivo feminino',
        definition: 'Firmeza de espírito diante do perigo, do medo ou da dificuldade.',
        lemma: 'coragem',
        pos: 'noun',
        general: ['bravura', 'valentia', 'ousadia', 'destemor', 'audácia'],
        formal: ['intrepidez', 'denodo', 'arrojo', 'magnanimidade'],
        simple: ['força', 'garra', 'firmeza'],
        narrative: ['sangue-frio', 'espírito inabalável', 'determinação feroz'],
        antonyms: ['medo', 'covardia', 'receio', 'hesitação'],
    },
    raiva: {
        grammarClass: 'Substantivo feminino',
        definition: 'Sentimento intenso de irritação, cólera ou indignação.',
        lemma: 'raiva',
        pos: 'noun',
        general: ['fúria', 'ira', 'ódio', 'indignação', 'irritação'],
        formal: ['cólera', 'exasperação', 'rancor', 'veemência'],
        simple: ['brabeza', 'nervoso', 'chateação'],
        narrative: ['fervor sombrio', 'ímpeto furioso', 'sangue fervendo'],
        antonyms: ['calma', 'serenidade', 'paciência', 'brandura'],
    },
    tristeza: {
        grammarClass: 'Substantivo feminino',
        definition: 'Estado afetivo de dor moral, abatimento ou melancolia.',
        lemma: 'tristeza',
        pos: 'noun',
        general: ['melancolia', 'pesar', 'desalento', 'amargura', 'desgosto'],
        formal: ['consternação', 'abatimento', 'desolação', 'aflição'],
        simple: ['desânimo', 'dor no peito', 'chateação'],
        narrative: ['peso silencioso', 'sombra interior'],
        antonyms: ['alegria', 'felicidade', 'júbilo', 'contentamento'],
    },
    alegria: {
        grammarClass: 'Substantivo feminino',
        definition: 'Sentimento vivo de contentamento, prazer ou felicidade.',
        lemma: 'alegria',
        pos: 'noun',
        general: ['felicidade', 'contentamento', 'entusiasmo', 'euforia', 'júbilo'],
        formal: ['regozijo', 'exultação', 'ventura', 'beatitude'],
        simple: ['animação', 'sorriso', 'prazer'],
        narrative: ['calor no peito', 'leveza radiante'],
        antonyms: ['tristeza', 'melancolia', 'pesar', 'desgosto'],
    },
    melancolia: {
        grammarClass: 'Substantivo feminino',
        definition: 'Estado de tristeza profunda, nostálgica e contemplativa.',
        lemma: 'melancolia',
        pos: 'noun',
        general: ['tristeza', 'nostalgia', 'desalento', 'amargura', 'saudade'],
        formal: ['abatimento', 'desânimo', 'languidez', 'pesar'],
        simple: ['tristeza', 'desânimo', 'falta de ânimo'],
        narrative: ['sombra no peito', 'vazio silencioso', 'peso nostálgico'],
        antonyms: ['alegria', 'euforia', 'entusiasmo', 'contentamento'],
    },
    esperança: {
        grammarClass: 'Substantivo feminino',
        definition: 'Confiança de que algo desejado irá acontecer.',
        lemma: 'esperança',
        pos: 'noun',
        general: ['confiança', 'fé', 'expectativa', 'otimismo', 'alento'],
        formal: ['perspectiva', 'anseio', 'credulidade'],
        simple: ['crença', 'ânimo', 'vontade'],
        narrative: ['centelha no escuro', 'fôlego renovado'],
        antonyms: ['desespero', 'desalento', 'descrença'],
    },
    desespero: {
        grammarClass: 'Substantivo masculino',
        definition: 'Perda completa de esperança; aflição extrema.',
        lemma: 'desespero',
        pos: 'noun',
        general: ['angústia', 'desalento', 'aflição', 'tormento', 'desolação'],
        formal: ['consternação', 'desesperança', 'agonia'],
        simple: ['pânico', 'aperto', 'falta de saída'],
        narrative: ['abismo sem fundo', 'grito sufocado'],
        antonyms: ['esperança', 'alívio', 'serenidade', 'confiança'],
    },
    silêncio: {
        grammarClass: 'Substantivo masculino',
        definition: 'Ausência completa ou parcial de som ou ruído.',
        lemma: 'silêncio',
        pos: 'noun',
        general: ['quietude', 'calmaria', 'mudez', 'sossego'],
        formal: ['taciturnidade', 'serenidade', 'mutismo'],
        simple: ['calma', 'sossego', 'paz'],
        narrative: ['quietude densa', 'silêncio sepulcral', 'pausa suspensa'],
        antonyms: ['barulho', 'estrondo', 'algazarra', 'ruído'],
    },
    barulho: {
        grammarClass: 'Substantivo masculino',
        definition: 'Som desagradável, intenso ou confuso; ruído.',
        lemma: 'barulho',
        pos: 'noun',
        general: ['ruído', 'estrondo', 'algazarra', 'alarido', 'som'],
        formal: ['estrépito', 'fragor', 'bulício', 'tumulto'],
        simple: ['zoada', 'som alto', 'bagunça'],
        narrative: ['eco ensurdecedor', 'tumulto súbito'],
        antonyms: ['silêncio', 'quietude', 'calmaria'],
    },
    espada: {
        grammarClass: 'Substantivo feminino',
        definition: 'Arma branca longa de lâmina cortante e punho.',
        lemma: 'espada',
        pos: 'noun',
        general: ['lâmina', 'aço', 'arma', 'sabre', 'gládio'],
        formal: ['estilete', 'florete', 'alfanje', 'montante'],
        simple: ['lâmina', 'arma'],
        narrative: ['aço frio', 'lâmina prateada', 'fio da espada'],
        antonyms: ['escudo', 'bainha'],
    },
    casa: {
        grammarClass: 'Substantivo feminino',
        definition: 'Edificação destinada à habitação; lar ou moradia.',
        lemma: 'casa',
        pos: 'noun',
        general: ['lar', 'moradia', 'residência', 'habitação', 'abrigo'],
        formal: ['domicílio', 'morada', 'solar', 'mansão'],
        simple: ['canto', 'teto', 'lugar de morar'],
        narrative: ['refúgio', 'paredes conhecidas'],
        antonyms: ['rua', 'deserto', 'relento'],
    },
    lugar: {
        grammarClass: 'Substantivo masculino',
        definition: 'Espaço determinado; localidade, ponto ou posição.',
        lemma: 'lugar',
        pos: 'noun',
        general: ['local', 'espaço', 'sítio', 'região', 'recinto'],
        formal: ['localidade', 'paragem', 'território', 'âmbito'],
        simple: ['canto', 'ponto', 'área'],
        narrative: ['cenário', 'palco', 'território'],
        antonyms: ['vazio', 'nenhum lugar'],
    },
    caminho: {
        grammarClass: 'Substantivo masculino',
        definition: 'Trajeto, via ou direção que leva de um ponto a outro.',
        lemma: 'caminho',
        pos: 'noun',
        general: ['trilha', 'estrada', 'percurso', 'rota', 'trajeto'],
        formal: ['senda', 'itinerário', 'vereda', 'via'],
        simple: ['rua', 'passagem', 'direção'],
        narrative: ['rumo', 'trilha estreita', 'jornada'],
        antonyms: ['obstáculo', 'impasse', 'atalho'],
    },
    tempo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Sucessão contínua dos instantes; duração ou época.',
        lemma: 'tempo',
        pos: 'noun',
        general: ['época', 'período', 'prazo', 'momento', 'duração'],
        formal: ['era', 'lapso', 'etapa', 'conjuntura'],
        simple: ['hora', 'fase', 'dia'],
        narrative: ['curso das horas', 'peso dos anos'],
        antonyms: ['eternidade', 'instante'],
    },
    momento: {
        grammarClass: 'Substantivo masculino',
        definition: 'Espaço breve de tempo; instante ou ocasião.',
        lemma: 'momento',
        pos: 'noun',
        general: ['instante', 'segundo', 'ocasião', 'oportunidade', 'hora'],
        formal: ['átimo', 'conjuntura', 'ensejo'],
        simple: ['hora', 'vez', 'minuto'],
        narrative: ['batida do coração', 'fração de segundo'],
        antonyms: ['eternidade', 'século', 'sempre'],
    },
    voz: {
        grammarClass: 'Substantivo feminino',
        definition: 'Som produzido pelas pregas vocais humanas; expressão.',
        lemma: 'voz',
        pos: 'noun',
        general: ['tom', 'timbre', 'fala', 'sussurro', 'eco'],
        formal: ['pronúncia', 'entoação', 'inflexão'],
        simple: ['fala', 'som'],
        narrative: ['fio de som', 'timbre grave'],
        antonyms: ['silêncio', 'mudez'],
    },
    olhos: {
        grammarClass: 'Substantivo masculino plural',
        definition: 'Órgãos da visão; expressão do olhar.',
        lemma: 'olho',
        pos: 'noun',
        general: ['vista', 'olhar', 'pupilas', 'íris'],
        formal: ['órgãos visuais', 'semblante'],
        simple: ['vista', 'olhar'],
        narrative: ['espelhos da alma', 'íris atentas'],
        antonyms: ['cegueira'],
    },
    rosto: {
        grammarClass: 'Substantivo masculino',
        definition: 'Parte anterior da cabeça humana; fisionomia.',
        lemma: 'rosto',
        pos: 'noun',
        general: ['face', 'semblante', 'feição', 'fisionomia'],
        formal: ['vulto', 'aspecto', 'expressão facial'],
        simple: ['cara', 'feições'],
        narrative: ['traços marcados', 'máscara serena'],
        antonyms: ['nuca', 'costas'],
    },
    coração: {
        grammarClass: 'Substantivo masculino',
        definition: 'Órgão vital ou sede simbólica das emoções e sentimentos.',
        lemma: 'coração',
        pos: 'noun',
        general: ['peito', 'alma', 'sentimento', 'âmago', 'espírito'],
        formal: ['íntimo', 'cerne', 'núcleo'],
        simple: ['peito', 'emoção'],
        narrative: ['pulso acelerado', 'centro do peito'],
        antonyms: ['razão fria', 'indiferença'],
    },
    mente: {
        grammarClass: 'Substantivo feminino',
        definition: 'Conjunto das faculdades intelectuais, memória e consciência.',
        lemma: 'mente',
        pos: 'noun',
        general: ['pensamento', 'intelecto', 'memória', 'consciência', 'cabeça'],
        formal: ['espírito', 'entendimento', 'cognição', 'raciocínio'],
        simple: ['cabeça', 'ideia', 'cérebro'],
        narrative: ['labirinto interior', 'pensamentos'],
        antonyms: ['corpo', 'instinto'],
    },
    segredo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Aquilo que deve ser mantido oculto ou desconhecido dos outros.',
        lemma: 'segredo',
        pos: 'noun',
        general: ['mistério', 'sigilo', 'confidência', 'enigma'],
        formal: ['arcano', 'reserva', 'inconfidência'],
        simple: ['coisa escondida', 'mistério'],
        narrative: ['verdade enterrada', 'pacto silencioso'],
        antonyms: ['revelação', 'segredo aberto', 'verdade pública'],
    },
    verdade: {
        grammarClass: 'Substantivo feminino',
        definition: 'Conformidade com os fatos reais; sinceridade e exatidão.',
        lemma: 'verdade',
        pos: 'noun',
        general: ['realidade', 'fato', 'certeza', 'sinceridade', 'exatidão'],
        formal: ['veracidade', 'autenticidade', 'evidência'],
        simple: ['fato', 'real', 'coisa certa'],
        narrative: ['verdade nua', 'fato irrefutável'],
        antonyms: ['mentira', 'engano', 'ilusão', 'farsa'],
    },
    mentira: {
        grammarClass: 'Substantivo feminino',
        definition: 'Afirmação intencionalmente contrária à verdade; farsa.',
        lemma: 'mentira',
        pos: 'noun',
        general: ['engano', 'farsa', 'invenção', 'embuste', 'ilusão'],
        formal: ['falácia', 'inverdade', 'ardil', 'simulacro'],
        simple: ['lorota', 'história inventada', 'engano'],
        narrative: ['teia de enganos', 'máscara frágil'],
        antonyms: ['verdade', 'sinceridade', 'fato'],
    },
    problema: {
        grammarClass: 'Substantivo masculino',
        definition: 'Questão difícil de resolver; obstáculo ou contratempo.',
        lemma: 'problema',
        pos: 'noun',
        general: ['obstáculo', 'dificuldade', 'impasse', 'contratempo', 'questão'],
        formal: ['óbice', 'entrave', 'dilema', 'adversidade'],
        simple: ['encrenca', 'aperto', 'dor de cabeça'],
        narrative: ['nó difícil de desatar', 'pedra no caminho'],
        antonyms: ['solução', 'saída', 'facilidade'],
    },
    força: {
        grammarClass: 'Substantivo feminino',
        definition: 'Capacidade de exercer pressão, energia, vigor ou poder.',
        lemma: 'força',
        pos: 'noun',
        general: ['vigor', 'potência', 'energia', 'poder', 'firmeza'],
        formal: ['pujança', 'ímpeto', 'robustez', 'veemência'],
        simple: ['garra', 'gás', 'firmeza'],
        narrative: ['chama interior', 'peso esmagador'],
        antonyms: ['fraqueza', 'fragilidade', 'debilidade'],
    },
    poder: {
        grammarClass: 'Substantivo masculino / Verbo',
        definition: 'Capacidade, autoridade ou domínio para agir e influenciar.',
        lemma: 'poder',
        pos: 'noun',
        general: ['autoridade', 'força', 'domínio', 'influência', 'controle'],
        formal: ['potestade', 'soberania', 'hegemonia', 'faculdade'],
        simple: ['força', 'mando', 'capacidade'],
        narrative: ['cetro invisível', 'força absoluta'],
        antonyms: ['impotência', 'fraqueza', 'submissão'],
    },
    amigo: {
        grammarClass: 'Substantivo / Adjetivo',
        definition: 'Pessoa ligada por afeto, confiança e companheirismo.',
        lemma: 'amigo',
        pos: 'noun',
        general: ['companheiro', 'aliado', 'parceiro', 'colega', 'camarada'],
        formal: ['confidente', 'par', 'benfeitor'],
        simple: ['parceiro', 'camarada', 'chegado'],
        narrative: ['irmão de escolha', 'ombro leal'],
        antonyms: ['inimigo', 'adversário', 'rival'],
    },
    inimigo: {
        grammarClass: 'Substantivo / Adjetivo',
        definition: 'Aquele que se opõe com hostilidade; adversário.',
        lemma: 'inimigo',
        pos: 'noun',
        general: ['adversário', 'rival', 'oponente', 'antagonista', 'hostil'],
        formal: ['contendor', 'detrator', 'desafeto'],
        simple: ['contra', 'rival'],
        narrative: ['sombra oposta', 'algoz declarado'],
        antonyms: ['amigo', 'aliado', 'parceiro'],
    },
    pessoa: {
        grammarClass: 'Substantivo feminino',
        definition: 'Ser humano; indivíduo.',
        lemma: 'pessoa',
        pos: 'noun',
        general: ['indivíduo', 'alguém', 'sujeito', 'figura', 'ser'],
        formal: ['cidadão', 'personalidade', 'ente'],
        simple: ['alguém', 'gente', 'cara'],
        narrative: ['alma', 'figura desconhecida'],
        antonyms: ['ninguém', 'objeto'],
    },
    vida: {
        grammarClass: 'Substantivo feminino',
        definition: 'Existência dos seres vivos; trajetória ou vitalidade.',
        lemma: 'vida',
        pos: 'noun',
        general: ['existência', 'trajetória', 'vitalidade', 'jornada', 'respiro'],
        formal: ['vivência', 'subsistência', 'percurso'],
        simple: ['dia a dia', 'história'],
        narrative: ['sopro vital', 'fio dos dias'],
        antonyms: ['morte', 'fim', 'extinção'],
    },
    morte: {
        grammarClass: 'Substantivo feminino',
        definition: 'Cessação definitiva da vida; fim ou extinção.',
        lemma: 'morte',
        pos: 'noun',
        general: ['fim', 'falecimento', 'óbito', 'ruína', 'extinção'],
        formal: ['passamento', 'trespasso', 'desenlace'],
        simple: ['fim', 'partida'],
        narrative: ['último suspiro', 'silêncio definitivo'],
        antonyms: ['vida', 'nascimento', 'existência'],
    },
    amor: {
        grammarClass: 'Substantivo masculino',
        definition: 'Sentimento profundo de afeto, ternura e devoção.',
        lemma: 'amor',
        pos: 'noun',
        general: ['afeto', 'carinho', 'paixão', 'ternura', 'devoção'],
        formal: ['afeição', 'dileção', 'estima', 'veneração'],
        simple: ['carinho', 'gostar', 'apego'],
        narrative: ['laço invisível', 'chama serena'],
        antonyms: ['ódio', 'rancor', 'indiferença', 'desprezo'],
    },
    dor: {
        grammarClass: 'Substantivo feminino',
        definition: 'Sensação penosa física ou sofrimento emocional.',
        lemma: 'dor',
        pos: 'noun',
        general: ['sofrimento', 'agonia', 'mágoa', 'tormento', 'aflição'],
        formal: ['padecimento', 'suplício', 'pesar'],
        simple: ['incômodo', 'aperto', 'tristeza'],
        narrative: ['pontada aguda', 'ferida aberta'],
        antonyms: ['alívio', 'prazer', 'conforto', 'alegria'],
    },
    sonho: {
        grammarClass: 'Substantivo masculino',
        definition: 'Sequência de imagens durante o sono ou desejo profundo.',
        lemma: 'sonho',
        pos: 'noun',
        general: ['desejo', 'devaneio', 'visão', 'esperança', 'aspiração'],
        formal: ['quimera', 'utopia', 'ideal', 'anseio'],
        simple: ['vontade', 'imaginação'],
        narrative: ['miragem noturna', 'promessa distante'],
        antonyms: ['pesadelo', 'realidade', 'desilusão'],
    },
    palavra: {
        grammarClass: 'Substantivo feminino',
        definition: 'Unidade linguística falada ou escrita; promessa.',
        lemma: 'palavra',
        pos: 'noun',
        general: ['termo', 'vocábulo', 'expressão', 'promessa', 'dizer'],
        formal: ['verbete', 'enunciado', 'juramento'],
        simple: ['fala', 'nome', 'recado'],
        narrative: ['sopro articulado', 'sentença gravada'],
        antonyms: ['silêncio', 'ato'],
    },
    noite: {
        grammarClass: 'Substantivo feminino',
        definition: 'Período entre o pôr e o nascer do sol; escuridão.',
        lemma: 'noite',
        pos: 'noun',
        general: ['madrugada', 'crepúsculo', 'anoitecer', 'escuridão'],
        formal: ['período noturno', 'noctívago', 'trevas'],
        simple: ['escuro', 'fim do dia'],
        narrative: ['véu noturno', 'horas escuras'],
        antonyms: ['dia', 'manhã', 'alvorada'],
    },
    dia: {
        grammarClass: 'Substantivo masculino',
        definition: 'Período de luz solar ou duração de vinte e quatro horas.',
        lemma: 'dia',
        pos: 'noun',
        general: ['manhã', 'jornada', 'claridade', 'data'],
        formal: ['período diurno', 'aurora', 'efeméride'],
        simple: ['tarde', 'sol', 'hoje'],
        narrative: ['horas claras', 'luz solar'],
        antonyms: ['noite', 'madrugada', 'escuridão'],
    },
    vento: {
        grammarClass: 'Substantivo masculino',
        definition: 'Movimento natural do ar na atmosfera; brisa ou ventania.',
        lemma: 'vento',
        pos: 'noun',
        general: ['brisa', 'ventania', 'rajada', 'aragem', 'sopro'],
        formal: ['zéfiro', 'vendaval', 'corrente de ar'],
        simple: ['ar', 'ventinho'],
        narrative: ['sopro gelado', 'lufada rápida'],
        antonyms: ['calmaria', 'abafamento'],
    },
    chuva: {
        grammarClass: 'Substantivo feminino',
        definition: 'Precipitação de gotas de água das nuvens.',
        lemma: 'chuva',
        pos: 'noun',
        general: ['garoa', 'aguaceiro', 'temporal', 'tormenta', 'chuvisco'],
        formal: ['precipitação', 'pluviosidade', 'borrasca'],
        simple: ['pingos', 'pé-d’água'],
        narrative: ['cortina d’água', 'tamborilar no telhado'],
        antonyms: ['seca', 'estiagem', 'sol'],
    },
    fogo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Combustão visível com calor e chamas; ardor.',
        lemma: 'fogo',
        pos: 'noun',
        general: ['chama', 'labareda', 'incêndio', 'brasa', 'ardor'],
        formal: ['ígneo', 'combustão', 'fogueira'],
        simple: ['calor', 'faísca'],
        narrative: ['língua flamejante', 'brasas vivas'],
        antonyms: ['água', 'gelo', 'frio'],
    },
    // === ADVÉRBIOS E CONECTIVOS ===
    rapidamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'Com rapidez, sem demora ou de forma apressada.',
        pos: 'adv',
        general: ['depressa', 'velozmente', 'prontamente', 'logo'],
        formal: ['celeremente', 'expeditamente', 'incontinenti'],
        simple: ['logo', 'num instante', 'sem demora'],
        narrative: ['num piscar de olhos', 'sem hesitar', 'às pressas', 'num salto'],
        antonyms: ['lentamente', 'devagar', 'pausadamente'],
    },
    lentamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'De maneira devagar, gradual ou pausada.',
        pos: 'adv',
        general: ['devagar', 'pausadamente', 'vagarosamente', 'aos poucos'],
        formal: ['gradualmente', 'paulatinamente', 'morosamente'],
        simple: ['sem pressa', 'devagarzinho', 'com calma'],
        narrative: ['passo a passo', 'sem pressa alguma'],
        antonyms: ['rapidamente', 'depressa', 'bruscamente'],
    },
    estranhamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'De modo incomum, peculiar ou inesperado.',
        pos: 'adv',
        general: ['curiosamente', 'peculiarmente', 'de forma incomum', 'bizarra'],
        formal: ['insolitamente', 'anomalamente', 'singularmente'],
        simple: ['de um jeito estranho', 'sem explicação'],
        narrative: ['de forma inquietante', 'com um ar insólito'],
        antonyms: ['normalmente', 'habitualmente', 'naturalmente'],
    },
    subitamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'De maneira repentina, inesperada ou brusca.',
        pos: 'adv',
        general: ['de repente', 'inesperadamente', 'bruscamente', 'de súbito'],
        formal: ['inopinadamente', 'ex abrupto', 'repentinamente'],
        simple: ['do nada', 'de uma hora para outra'],
        narrative: ['num sobressalto', 'sem aviso', 'como um relâmpago'],
        antonyms: ['gradualmente', 'lentamente', 'aos poucos'],
    },
    muito: {
        grammarClass: 'Advérbio de intensidade / Pronome',
        definition: 'Em grande quantidade, grau ou intensidade.',
        pos: 'adv',
        general: ['bastante', 'demais', 'extremamente', 'imensamente'],
        formal: ['sobremodo', 'acentuadamente', 'consideravelmente'],
        simple: ['bem', 'pra valer', 'demais'],
        narrative: ['profundamente', 'intensamente', 'além da conta'],
        antonyms: ['pouco', 'escasso', 'levemente'],
    },
    bastante: {
        grammarClass: 'Advérbio de intensidade / Pronome',
        definition: 'Em grau considerável ou suficiente; em boa quantidade.',
        pos: 'adv',
        general: ['muito', 'consideravelmente', 'suficientemente', 'assaz', 'razoavelmente'],
        formal: ['sobremaneira', 'acentuadamente', 'satisfatoriamente'],
        simple: ['bem', 'o bastante', 'muito'],
        narrative: ['de sobra', 'em boa medida', 'intensamente'],
        antonyms: ['pouco', 'insuficiente', 'escasso', 'mal'],
    },
    pouco: {
        grammarClass: 'Advérbio / Pronome',
        definition: 'Em pequena quantidade, grau ou intensidade.',
        pos: 'adv',
        general: ['escassamente', 'levemente', 'raramente', 'mal'],
        formal: ['exiguamente', 'parcamente', 'modicamente'],
        simple: ['quase nada', 'um tico', 'de leve'],
        narrative: ['a conta-gotas', 'mal e mal'],
        antonyms: ['muito', 'bastante', 'demais'],
    },
    sempre: {
        grammarClass: 'Advérbio de tempo',
        definition: 'Em todo tempo; continuamente ou sem exceção.',
        pos: 'adv',
        general: ['continuamente', 'constantemente', 'frequentemente', 'eternamente'],
        formal: ['perpetuamente', 'incessantemente', 'invariavelmente'],
        simple: ['toda hora', 'direto', 'sem parar'],
        narrative: ['como lei imutável', 'sem trégua'],
        antonyms: ['nunca', 'jamais', 'raramente'],
    },
    nunca: {
        grammarClass: 'Advérbio de negação / tempo',
        definition: 'Em tempo algum; em nenhuma ocasião.',
        pos: 'adv',
        general: ['jamais', 'em hipótese alguma', 'de forma alguma'],
        formal: ['em tempo algum', 'em circunstância alguma'],
        simple: ['nem uma vez', 'de jeito nenhum'],
        narrative: ['nem em mil anos', 'em tempo algum'],
        antonyms: ['sempre', 'frequentemente', 'constantemente'],
    },
    talvez: {
        grammarClass: 'Advérbio de dúvida',
        definition: 'Indica possibilidade, hipótese ou incerteza.',
        pos: 'adv',
        general: ['quem sabe', 'possivelmente', 'provavelmente', 'porventura'],
        formal: ['eventualmente', 'acaso', 'quiçá'],
        simple: ['pode ser', 'vai ver'],
        narrative: ['por um acaso', 'quem sabe'],
        antonyms: ['certamente', 'com certeza', 'definitivamente'],
    },
    certamente: {
        grammarClass: 'Advérbio de afirmação',
        definition: 'Com toda certeza; sem dúvida.',
        pos: 'adv',
        general: ['com certeza', 'indubitavelmente', 'seguramente', 'decididamente'],
        formal: ['indiscutivelmente', 'inquestionavelmente', 'inegavelmente'],
        simple: ['claro', 'sem dúvida', 'pode apostar'],
        narrative: ['sem sombra de dúvida', 'com firmeza absoluta'],
        antonyms: ['talvez', 'duvidosamente', 'possivelmente'],
    },
    apenas: {
        grammarClass: 'Advérbio de exclusão / tempo',
        definition: 'Somente, unicamente; ou logo que.',
        pos: 'adv',
        general: ['somente', 'unicamente', 'simplesmente', 'exclusivamente'],
        formal: ['tão somente', 'estritamente'],
        simple: ['só', 'nada mais que'],
        narrative: ['nada além de', 'só e nada mais'],
        antonyms: ['também', 'inclusive', 'além disso'],
    },
    quase: {
        grammarClass: 'Advérbio de intensidade / aproximação',
        definition: 'Por pouco; próximo de atingir ou acontecer.',
        pos: 'adv',
        general: ['praticamente', 'aproximadamente', 'por pouco', 'perto de'],
        formal: ['virtualmente', 'sensivelmente', 'por um triz'],
        simple: ['por pouco', 'bem perto'],
        narrative: ['por um fio', 'à beira de'],
        antonyms: ['completamente', 'exatamente', 'nunca'],
    },
    agora: {
        grammarClass: 'Advérbio de tempo',
        definition: 'Neste exato instante; na época atual.',
        pos: 'adv',
        general: ['neste instante', 'atualmente', 'hoje', 'já', 'imediatamente'],
        formal: ['presentemente', 'doravante', 'neste momento'],
        simple: ['já', 'nessa hora'],
        narrative: ['neste exato segundo', 'sob o peso do presente'],
        antonyms: ['antes', 'depois', 'outrora'],
    },
    depois: {
        grammarClass: 'Advérbio de tempo',
        definition: 'Em momento posterior; em seguida.',
        pos: 'adv',
        general: ['em seguida', 'posteriormente', 'adiante', 'logo após'],
        formal: ['ulteriormente', 'subsequentemente', 'a posteriori'],
        simple: ['mais tarde', 'aí', 'logo'],
        narrative: ['passado algum tempo', 'na sequência'],
        antonyms: ['antes', 'previamente', 'agora'],
    },
    antes: {
        grammarClass: 'Advérbio de tempo',
        definition: 'Em tempo anterior; precedentemente.',
        pos: 'adv',
        general: ['anteriormente', 'previamente', 'outrora', 'antigamente'],
        formal: ['precedentemente', 'de antemão', 'preliminarmente'],
        simple: ['mais cedo', 'primeiro', 'lá atrás'],
        narrative: ['em tempos idos', 'antes de tudo'],
        antonyms: ['depois', 'posteriormente', 'agora'],
    },
    realmente: {
        grammarClass: 'Advérbio de afirmação / modo',
        definition: 'De fato; na realidade, verdadeiramente.',
        pos: 'adv',
        general: ['de fato', 'verdadeiramente', 'efetivamente', 'na verdade'],
        formal: ['concretamente', 'com efeito', 'incontestavelmente'],
        simple: ['mesmo', 'de verdade', 'sério'],
        narrative: ['sem disfarce', 'de forma irrefutável'],
        antonyms: ['supostamente', 'aparentemente', 'falsamente'],
    },
    finalmente: {
        grammarClass: 'Advérbio de tempo',
        definition: 'Por fim; após longa espera ou sequência de fatos.',
        pos: 'adv',
        general: ['por fim', 'enfim', 'afinal', 'ao final'],
        formal: ['ultimamente', 'por derradeiro', 'conclusivamente'],
        simple: ['até que enfim', 'no fim'],
        narrative: ['após longa espera', 'ao cabo de tudo'],
        antonyms: ['inicialmente', 'primeiramente', 'nunca'],
    },
    suavemente: {
        grammarClass: 'Advérbio de modo',
        definition: 'Com suavidade, delicadeza ou brandura.',
        pos: 'adv',
        general: ['delicadamente', 'levemente', 'brandamente', 'docemente'],
        formal: ['tenuemente', 'amenamente', 'serenamente'],
        simple: ['devagarinho', 'com jeito', 'de leve'],
        narrative: ['como quem não quer quebrar', 'com toque de pluma'],
        antonyms: ['bruscamente', 'rudemente', 'violentamente'],
    },
    bruscamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'De maneira súbita, áspera ou repentina.',
        pos: 'adv',
        general: ['subitamente', 'repentinamente', 'abruptamente', 'rudemente'],
        formal: ['inopinadamente', 'ex abrupto', 'rispidamente'],
        simple: ['de supetão', 'do nada', 'sem jeito'],
        narrative: ['num golpe seco', 'sem aviso'],
        antonyms: ['suavemente', 'gradualmente', 'delicadamente'],
    },
    silenciosamente: {
        grammarClass: 'Advérbio de modo',
        definition: 'Sem fazer ruído; de modo quieto e discreto.',
        pos: 'adv',
        general: ['em silêncio', 'caladamente', 'discretamente', 'sem ruído'],
        formal: ['tacitamente', 'silenciosamente', 'em mutismo'],
        simple: ['quietinho', 'na moita', 'sem barulho'],
        narrative: ['como uma sombra', 'sem quebrar a quietude'],
        antonyms: ['ruidosamente', 'barulhentamente', 'estrondosamente'],
    },
    mas: {
        grammarClass: 'Conjunção adversativa',
        definition: 'Indica oposição, contraste ou ressalva entre ideias.',
        pos: 'adv',
        general: ['porém', 'contudo', 'todavia', 'entretanto', 'no entanto'],
        formal: ['não obstante', 'conquanto', 'em contrapartida'],
        simple: ['só que', 'ainda assim'],
        narrative: ['apesar disso', 'mesmo assim'],
        antonyms: ['portanto', 'logo', 'assim'],
    },
    porém: {
        grammarClass: 'Conjunção adversativa',
        definition: 'Introduz ideia contrária ou restritiva ao que foi dito.',
        pos: 'adv',
        general: ['contudo', 'todavia', 'entretanto', 'no entanto', 'mas'],
        formal: ['não obstante', 'conquanto', 'malgrado isso'],
        simple: ['só que', 'mas'],
        narrative: ['apesar de tudo', 'ainda assim'],
        antonyms: ['portanto', 'consequentemente', 'logo'],
    },
    portanto: {
        grammarClass: 'Conjunção conclusiva',
        definition: 'Introduz conclusão ou consequência lógica.',
        pos: 'adv',
        general: ['logo', 'assim', 'por isso', 'desse modo', 'então'],
        formal: ['consequentemente', 'por conseguinte', 'destarte'],
        simple: ['então', 'por isso', 'daí'],
        narrative: ['como desfecho natural', 'por força disso'],
        antonyms: ['contudo', 'entretanto', 'todavia'],
    },
    porque: {
        grammarClass: 'Conjunção explicativa / causal',
        definition: 'Indica a causa, motivo ou justificativa de algo.',
        pos: 'adv',
        general: ['pois', 'já que', 'visto que', 'uma vez que', 'como'],
        formal: ['porquanto', 'dado que', 'em virtude de'],
        simple: ['já que', 'por causa que'],
        narrative: ['pela simples razão de que', 'impelido por'],
        antonyms: ['embora', 'apesar de'],
    },
    embora: {
        grammarClass: 'Conjunção concessiva',
        definition: 'Indica concessão ou fato contrário que não impede o principal.',
        pos: 'adv',
        general: ['ainda que', 'apesar de', 'mesmo que', 'conquanto'],
        formal: ['posto que', 'malgrado', 'não obstante'],
        simple: ['mesmo que', 'apesar'],
        narrative: ['ainda que pesasse', 'mesmo diante de'],
        antonyms: ['porque', 'portanto'],
    },
    // === EXPRESSÕES COMPOSTAS E LOCUÇÕES ===
    'de repente': {
        grammarClass: 'Locução adverbial',
        definition: 'De modo súbito, sem aviso prévio ou preparação.',
        pos: 'phrase',
        general: ['subitamente', 'inesperadamente', 'de súbito', 'bruscamente'],
        formal: ['inopinadamente', 'repentinamente', 'de improviso'],
        simple: ['do nada', 'sem aviso', 'num instante'],
        narrative: ['num sobressalto', 'sem prévio aviso', 'num piscar de olhos'],
        antonyms: ['aos poucos', 'gradualmente', 'lentamente'],
    },
    'por um momento': {
        grammarClass: 'Locução adverbial',
        definition: 'Durante um curto espaço de tempo.',
        pos: 'phrase',
        general: ['por um instante', 'brevemente', 'por segundos', 'num átimo'],
        formal: ['efemeramente', 'transitoriamente', 'por breve lapso'],
        simple: ['por um segundo', 'rapidinho', 'um instante'],
        narrative: ['pelo espaço de um suspiro', 'numa fração de segundo', 'por um piscar'],
        antonyms: ['continuamente', 'permanentemente', 'longamente'],
    },
    'em silêncio': {
        grammarClass: 'Locução adverbial',
        definition: 'Sem produzir som, ruído ou palavras.',
        pos: 'phrase',
        general: ['calado', 'silenciosamente', 'sem ruído', 'sem dizer palavra'],
        formal: ['tacitamente', 'em recolhimento', 'em mutismo'],
        simple: ['quieto', 'sem falar nada', 'calado'],
        narrative: ['mergulhado na quietude', 'sem quebrar o sossego', 'em muda atenção'],
        antonyms: ['em voz alta', 'ruidosamente', 'barulhentamente'],
    },
    'mais uma vez': {
        grammarClass: 'Locução adverbial',
        definition: 'Em repetição a algo que já ocorreu anteriormente.',
        pos: 'phrase',
        general: ['novamente', 'outra vez', 'de novo', 'tornando a'],
        formal: ['reiteradamente', 'uma vez mais', 'novamente'],
        simple: ['de novo', 'outra vez'],
        narrative: ['repetindo o ciclo', 'uma vez mais', 'como antes'],
        antonyms: ['pela última vez', 'nunca mais', 'ineditamente'],
    },
    'ao mesmo tempo': {
        grammarClass: 'Locução adverbial',
        definition: 'No mesmo instante ou de forma simultânea.',
        pos: 'phrase',
        general: ['simultaneamente', 'no mesmo instante', 'juntamente', 'em paralelo'],
        formal: ['concomitantemente', 'a um só tempo', 'em sincronia'],
        simple: ['junto', 'na mesma hora'],
        narrative: ['num mesmo compasso', 'em uníssono', 'a um só tempo'],
        antonyms: ['separadamente', 'sucessivamente', 'depois'],
    },
    'no entanto': {
        grammarClass: 'Locução conjuntiva adversativa',
        definition: 'Indica contraste, ressalva ou oposição em relação ao que foi dito.',
        pos: 'phrase',
        general: ['contudo', 'todavia', 'porém', 'entretanto', 'apesar disso'],
        formal: ['não obstante', 'todavia', 'conquanto'],
        simple: ['mas', 'só que', 'porém'],
        narrative: ['ainda assim', 'mesmo assim', 'apesar de tudo'],
        antonyms: ['portanto', 'assim', 'consequentemente'],
    },
    'sem dúvida': {
        grammarClass: 'Locução adverbial',
        definition: 'Com certeza absoluta; de maneira indiscutível.',
        pos: 'phrase',
        general: ['certamente', 'indubitavelmente', 'com certeza', 'inegavelmente'],
        formal: ['inquestionavelmente', 'irrefutavelmente', 'decididamente'],
        simple: ['claro', 'com certeza', 'sem erro'],
        narrative: ['fora de questão', 'sem sombra de dúvida'],
        antonyms: ['talvez', 'duvidosamente', 'possivelmente'],
    },
    'já haviam': {
        grammarClass: 'Locução verbal',
        definition: 'Expressa ação anterior a outro fato passado.',
        pos: 'phrase',
        general: ['tinham antes', 'já tinham', 'haviam previamente'],
        formal: ['outrora haviam', 'anteriormente tinham'],
        simple: ['já tinham', 'antes tinham'],
        narrative: ['há tempos tinham', 'desde antes haviam'],
        antonyms: ['ainda não haviam', 'nunca tinham'],
    },
    'não conseguia': {
        grammarClass: 'Locução verbal',
        definition: 'Expressa incapacidade ou impossibilidade no passado.',
        pos: 'phrase',
        general: ['era incapaz de', 'não podia', 'falhava em', 'não lograva'],
        formal: ['via-se impedido de', 'não lograva', 'carecia de meios para'],
        simple: ['não dava conta de', 'não podia'],
        narrative: ['lutava em vão para', 'sentia-se incapaz de'],
        antonyms: ['conseguia', 'lograva', 'era capaz de'],
    },
    'por outro lado': {
        grammarClass: 'Locução conjuntiva',
        definition: 'Apresenta aspecto oposto, alternativo ou complementar.',
        pos: 'phrase',
        general: ['em contrapartida', 'entretanto', 'contudo', 'ao passo que'],
        formal: ['por outra via', 'em contraposição', 'não obstante'],
        simple: ['já por outro lado', 'mas também'],
        narrative: ['pelo reverso da moeda', 'sob outro ângulo'],
        antonyms: ['da mesma forma', 'igualmente'],
    },
    'além disso': {
        grammarClass: 'Locução adverbial / conectiva',
        definition: 'Acrescenta informação, argumento ou elemento adicional.',
        pos: 'phrase',
        general: ['ademais', 'outrossim', 'ainda', 'somado a isso'],
        formal: ['ademais', 'outrossim', 'em acréscimo'],
        simple: ['fora isso', 'e mais', 'também'],
        narrative: ['como se não bastasse', 'somado ao que já havia'],
        antonyms: ['exceto isso', 'contudo'],
    },
    'apesar disso': {
        grammarClass: 'Locução conjuntiva concessiva',
        definition: 'Indica que algo ocorre contrariando o obstáculo mencionado.',
        pos: 'phrase',
        general: ['ainda assim', 'mesmo assim', 'contudo', 'no entanto'],
        formal: ['não obstante', 'malgrado isso', 'todavia'],
        simple: ['mesmo assim', 'mas'],
        narrative: ['contra todas as expectativas', 'a despeito de tudo'],
        antonyms: ['por isso', 'portanto', 'consequentemente'],
    },
    'em seguida': {
        grammarClass: 'Locução adverbial',
        definition: 'Logo após; imediatamente na sequência.',
        pos: 'phrase',
        general: ['logo depois', 'na sequência', 'ato contínuo', 'depois'],
        formal: ['subsequentemente', 'ulteriormente', 'sucessivamente'],
        simple: ['aí', 'logo após', 'depois'],
        narrative: ['sem perder o ritmo', 'no instante seguinte'],
        antonyms: ['antes', 'anteriormente'],
    },
    'aos poucos': {
        grammarClass: 'Locução adverbial',
        definition: 'De modo lento, progressivo e gradual.',
        pos: 'phrase',
        general: ['gradualmente', 'pouco a pouco', 'devagar', 'progressivamente'],
        formal: ['paulatinamente', 'gradativamente'],
        simple: ['devagarinho', 'um pouco por vez'],
        narrative: ['gota a gota', 'sem pressa alguma'],
        antonyms: ['de repente', 'subitamente', 'bruscamente'],
    },
    'pouco a pouco': {
        grammarClass: 'Locução adverbial',
        definition: 'De forma gradual, etapa por etapa.',
        pos: 'phrase',
        general: ['aos poucos', 'gradualmente', 'progressivamente', 'devagar'],
        formal: ['paulatinamente', 'gradativamente'],
        simple: ['devagar', 'um pouco de cada vez'],
        narrative: ['passo a passo', 'lenta e seguramente'],
        antonyms: ['de repente', 'subitamente', 'num instante'],
    },
    'na verdade': {
        grammarClass: 'Locução adverbial',
        definition: 'De fato; conforme a realidade dos fatos.',
        pos: 'phrase',
        general: ['de fato', 'realmente', 'efetivamente', 'na realidade'],
        formal: ['com efeito', 'em verdade', 'concretamente'],
        simple: ['no fim das contas', 'pra falar a verdade'],
        narrative: ['no fundo', 'por trás das aparências'],
        antonyms: ['aparentemente', 'ilusoriamente'],
    },
    'com certeza': {
        grammarClass: 'Locução adverbial',
        definition: 'Sem margem de dúvida; seguramente.',
        pos: 'phrase',
        general: ['certamente', 'sem dúvida', 'seguramente', 'indubitavelmente'],
        formal: ['indiscutivelmente', 'decididamente'],
        simple: ['claro', 'lógico', 'pode crer'],
        narrative: ['fora de qualquer dúvida', 'com absoluta convicção'],
        antonyms: ['talvez', 'possivelmente'],
    },
    'por acaso': {
        grammarClass: 'Locução adverbial',
        definition: 'Acidentalmente, sem intenção ou de modo fortuito.',
        pos: 'phrase',
        general: ['acidentalmente', 'casualmente', 'sem querer', 'fortuitamente'],
        formal: ['eventualmente', 'porventura', 'fortuitamente'],
        simple: ['sem querer', 'do nada'],
        narrative: ['por capricho do destino', 'num encontro fortuito'],
        antonyms: ['propositalmente', 'intencionalmente'],
    },
    'de novo': {
        grammarClass: 'Locução adverbial',
        definition: 'Mais uma vez; em repetição.',
        pos: 'phrase',
        general: ['novamente', 'outra vez', 'mais uma vez'],
        formal: ['reiteradamente', 'uma vez mais'],
        simple: ['outra vez', 'de novo'],
        narrative: ['tornando ao mesmo ponto', 'em novo ciclo'],
        antonyms: ['nunca mais', 'pela primeira vez'],
    },
    'outra vez': {
        grammarClass: 'Locução adverbial',
        definition: 'Novamente; em nova ocasião.',
        pos: 'phrase',
        general: ['novamente', 'de novo', 'mais uma vez'],
        formal: ['reiteradamente', 'uma vez mais'],
        simple: ['de novo'],
        narrative: ['mais uma vez', 'como outrora'],
        antonyms: ['nunca mais', 'pela última vez'],
    },
    'por fim': {
        grammarClass: 'Locução adverbial',
        definition: 'Finalmente; como conclusão ou último evento.',
        pos: 'phrase',
        general: ['finalmente', 'enfim', 'afinal', 'ao final'],
        formal: ['por derradeiro', 'ultimamente'],
        simple: ['no fim', 'até que enfim'],
        narrative: ['ao cabo de tudo', 'no último ato'],
        antonyms: ['no início', 'primeiramente'],
    },
    'de fato': {
        grammarClass: 'Locução adverbial',
        definition: 'Realmente, verdadeiramente, na prática.',
        pos: 'phrase',
        general: ['realmente', 'na verdade', 'efetivamente', 'verdadeiramente'],
        formal: ['com efeito', 'concretamente'],
        simple: ['mesmo', 'de verdade'],
        narrative: ['sem sombra de engano', 'na realidade'],
        antonyms: ['em tese', 'aparentemente'],
    },
    'diante disso': {
        grammarClass: 'Locução conjuntiva / adverbial',
        definition: 'Em face do que foi apresentado; como consequência.',
        pos: 'phrase',
        general: ['por isso', 'assim', 'portanto', 'perante isso'],
        formal: ['em vista disso', 'destarte', 'por conseguinte'],
        simple: ['com isso', 'então'],
        narrative: ['perante tal cenário', 'sob esse peso'],
        antonyms: ['apesar disso', 'independentemente disso'],
    },
    'logo depois': {
        grammarClass: 'Locução adverbial',
        definition: 'Pouco tempo após; em seguida.',
        pos: 'phrase',
        general: ['em seguida', 'imediatamente após', 'pouco depois'],
        formal: ['ato contínuo', 'subsequentemente'],
        simple: ['logo após', 'aí'],
        narrative: ['instantes depois', 'mal o eco se apagou'],
        antonyms: ['muito antes', 'previamente'],
    },
    fazer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Executar, realizar, construir ou produzir algo.',
        lemma: 'fazer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['realizar', 'executar', 'praticar', 'elaborar', 'construir', 'criar'],
        formal: ['efetuar', 'empreender', 'concretizar', 'consumar'],
        simple: ['criar', 'preparar', 'aprontar'],
        narrative: ['consumar', 'forjar', 'tecer', 'pôr em prática'],
        antonyms: ['desfazer', 'anular', 'destruir'],
    },
    estar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Encontrar-se em determinado estado, lugar ou condição.',
        lemma: 'estar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['permanecer', 'ficar', 'encontrar-se', 'achar-se'],
        formal: ['situar-se', 'residir', 'subsistir'],
        simple: ['ficar', 'andar', 'viver'],
        narrative: ['jazer', 'repousar', 'demorar-se'],
        antonyms: ['partir', 'ausentar-se'],
    },
    ter: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Possuir, conter, experimentar ou manter consigo.',
        lemma: 'ter',
        pos: 'verb',
        verbForm: 'inf',
        general: ['possuir', 'conter', 'manter', 'guardar', 'deter'],
        formal: ['ostentar', 'dispor de', 'albergar'],
        simple: ['ficar com', 'guardar', 'carregar'],
        narrative: ['abrigar', 'trazer consigo', 'conservar'],
        antonyms: ['perder', 'carecer', 'faltar'],
    },
    ir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Mover-se de um lugar a outro; partir rumo a algum destino.',
        lemma: 'ir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['partir', 'seguir', 'caminhar', 'dirigir-se', 'avançar'],
        formal: ['deslocar-se', 'encaminhar-se', 'rumar'],
        simple: ['andar', 'partir', 'sair'],
        narrative: ['avançar', 'marchar', 'embrenhar-se'],
        antonyms: ['vir', 'voltar', 'regressar'],
    },
    vir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Mover-se em direção ao ponto de referência; chegar ou surgir.',
        lemma: 'vir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['chegar', 'aproximar-se', 'aparecer', 'regressar'],
        formal: ['comparecer', 'acorrer', 'achegar-se'],
        simple: ['aparecer', 'chegar'],
        narrative: ['surgir', 'acudir', 'assomar'],
        antonyms: ['ir', 'partir', 'afastar-se'],
    },
    dar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Entregar, oferecer, conceder ou provocar algo.',
        lemma: 'dar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['entregar', 'oferecer', 'conceder', 'ceder', 'doar'],
        formal: ['ofertar', 'outorgar', 'prover'],
        simple: ['entregar', 'passar', 'emprestar'],
        narrative: ['estender', 'confiar', 'legar'],
        antonyms: ['tirar', 'tomar', 'reter'],
    },
    querer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter vontade, desejo ou intenção de algo.',
        lemma: 'querer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['desejar', 'pretender', 'ambicionar', 'almejar'],
        formal: ['aspirar a', 'anseiar por', 'pleitear'],
        simple: ['gostar de', 'ter vontade'],
        narrative: ['ansiar', 'cobiçar', 'cobrar para si'],
        antonyms: ['recusar', 'rejeitar', 'abominar'],
    },
    parecer: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Ter aparência de; dar a impressão ou assemelhar-se.',
        lemma: 'parecer',
        pos: 'verb',
        verbForm: 'inf',
        general: ['assemelhar-se', 'lembrar', 'figurar', 'aparentar'],
        formal: ['afigurar-se', 'evidenciar', 'denotar'],
        simple: ['dar a impressão', 'lembrar'],
        narrative: ['sugerir', 'transparecer', 'simular'],
        antonyms: ['diferir', 'destoar'],
    },
    deixar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Abandonar, soltar, permitir ou legar algo.',
        lemma: 'deixar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['abandonar', 'largar', 'soltar', 'permitir', 'ceder'],
        formal: ['abdicar de', 'legar', 'consentir'],
        simple: ['largar', 'sair de', 'soltar'],
        narrative: ['desamparar', 'despregar-se', 'entregar'],
        antonyms: ['manter', 'segurar', 'reter'],
    },
    levar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Transportar, conduzir ou guiar alguém ou algo consigo.',
        lemma: 'levar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['conduzir', 'transportar', 'carregar', 'guiar', 'trazer'],
        formal: ['encaminhar', 'transferir', 'escortar'],
        simple: ['carregar', 'puxar', 'trazer'],
        narrative: ['arrastar', 'guiar', 'portar'],
        antonyms: ['deixar', 'largar', 'trazer de volta'],
    },
    passar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Transcorrer, atravessar, entregar ou ultrapassar.',
        lemma: 'passar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['atravessar', 'cruzar', 'transcorrer', 'seguir', 'ultrapassar'],
        formal: ['transpor', 'percorrer', 'decorrer'],
        simple: ['ir além', 'entregar', 'correr'],
        narrative: ['deslizar', 'transpor', 'rasgar caminho'],
        antonyms: ['parar', 'deter-se', 'estagnar'],
    },
    tomar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Apoderar-se, segurar, beber ou assumir algo.',
        lemma: 'tomar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['pegar', 'segurar', 'agarrar', 'assumir', 'capturar'],
        formal: ['apossar-se de', 'absorver', 'adotar'],
        simple: ['pegar', 'agarrar', 'beber'],
        narrative: ['tomar posse', 'arrebatar', 'colher'],
        antonyms: ['largar', 'devolver', 'entregar'],
    },
    pedir: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Solicitar algo a alguém; rogar ou exigir.',
        lemma: 'pedir',
        pos: 'verb',
        verbForm: 'inf',
        general: ['solicitar', 'rogar', 'suplicar', 'requerer', 'implorar'],
        formal: ['reivindicar', 'postular', 'suplicar'],
        simple: ['perguntar por', 'querer'],
        narrative: ['clamar', 'suplicar', 'mendigar'],
        antonyms: ['oferecer', 'conceder', 'dar'],
    },
    perder: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Deixar de possuir, ser derrotado ou extraviar-se.',
        lemma: 'perder',
        pos: 'verb',
        verbForm: 'inf',
        general: ['extraviar', 'desperdiçar', 'ceder', 'sucumbir'],
        formal: ['desbaratar', 'malograr', 'sucumbir'],
        simple: ['ficar sem', 'errar', 'cair'],
        narrative: ['ver escapar', 'desvanecer-se', 'render-se'],
        antonyms: ['ganhar', 'encontrar', 'conquistar'],
    },
    ganhar: {
        grammarClass: 'Verbo (infinitivo)',
        definition: 'Conquistar, vencer, receber ou obter vantagem.',
        lemma: 'ganhar',
        pos: 'verb',
        verbForm: 'inf',
        general: ['conquistar', 'vencer', 'obter', 'alcançar', 'adquirir'],
        formal: ['auferir', 'granjear', 'lograr'],
        simple: ['receber', 'pegar', 'lucrar'],
        narrative: ['arrebatar', 'colher frutos', 'triunfar'],
        antonyms: ['perder', 'ceder', 'fracassar'],
    },
    porta: {
        grammarClass: 'Substantivo feminino',
        definition: 'Abertura ou folha articulada que dá passagem a um recinto.',
        pos: 'noun',
        general: ['entrada', 'portal', 'acesso', 'saída', 'passagem'],
        formal: ['umbral', 'pórtico', 'soleira'],
        simple: ['entrada', 'abertura'],
        narrative: ['batente', 'portal', 'soleira'],
        antonyms: ['parede', 'muro'],
    },
    janela: {
        grammarClass: 'Substantivo feminino',
        definition: 'Abertura em parede destinada a entrada de luz e ar.',
        pos: 'noun',
        general: ['abertura', 'sacada', 'vidraça', 'fresta', 'viso'],
        formal: ['basculante', 'claraboia', 'vitral'],
        simple: ['vidro', 'fresta'],
        narrative: ['moldura', 'parapeito', 'fresta luminosa'],
        antonyms: ['muro', 'parede fechada'],
    },
    mão: {
        grammarClass: 'Substantivo feminino',
        definition: 'Extremidade articulada do braço humano usada para segurar e tocar.',
        pos: 'noun',
        general: ['palma', 'punho', 'dedos', 'garra'],
        formal: ['destra', 'extremidade'],
        simple: ['palma', 'punho'],
        narrative: ['palma calosa', 'dedos trêmulos', 'punho cerrado'],
        antonyms: [],
    },
    corpo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Estrutura física de um ser humano ou criatura; conjunto material.',
        pos: 'noun',
        general: ['físico', 'vulto', 'figura', 'estatura', 'organismo'],
        formal: ['soma', 'matéria', 'compleição'],
        simple: ['físico', 'jeito'],
        narrative: ['silhueta', 'carne', 'figura', 'vulto'],
        antonyms: ['alma', 'espírito'],
    },
    alma: {
        grammarClass: 'Substantivo feminino',
        definition: 'Essência imaterial, sentimento profundo ou espírito de alguém.',
        pos: 'noun',
        general: ['espírito', 'essência', 'índole', 'âmago', 'psique'],
        formal: ['ânimo', 'consciência', 'intelecto'],
        simple: ['coração', 'mente', 'espírito'],
        narrative: ['centelha interior', 'peito', 'ser'],
        antonyms: ['corpo', 'matéria'],
    },
    sangue: {
        grammarClass: 'Substantivo masculino',
        definition: 'Fluido vital que circula pelas veias; linhagem ou vigor.',
        pos: 'noun',
        general: ['veia', 'linhagem', 'seiva', 'pulso', 'vigor'],
        formal: ['plasma', 'estirpe', 'parentesco'],
        simple: ['pulso', 'família'],
        narrative: ['líquido escarlate', 'pulso quente', 'herança'],
        antonyms: [],
    },
    água: {
        grammarClass: 'Substantivo feminino',
        definition: 'Líquido vital transparente encontrado em rios, chuvas e mares.',
        pos: 'noun',
        general: ['corrente', 'líquido', 'enxurrada', 'fluxo'],
        formal: ['manancial', 'caudal', 'linfa'],
        simple: ['líquido', 'chuva'],
        narrative: ['superfície líquida', 'véu cristalino', 'correnteza'],
        antonyms: ['fogo', 'seca', 'chama'],
    },
    céu: {
        grammarClass: 'Substantivo masculino',
        definition: 'Abóbada celeste visível acima da terra; firmamento ou paraíso.',
        pos: 'noun',
        general: ['firmamento', 'horizonte', 'abóbada', 'espaço'],
        formal: ['éter', 'abóbada celeste', 'zenite'],
        simple: ['alto', 'ar', 'paraíso'],
        narrative: ['manto celeste', 'horizonte alto', 'vastidão azul'],
        antonyms: ['abismo', 'inferno', 'solo'],
    },
    terra: {
        grammarClass: 'Substantivo feminino',
        definition: 'Solo, chão firme, território ou o próprio planeta.',
        pos: 'noun',
        general: ['solo', 'chão', 'terreno', 'região', 'território'],
        formal: ['gleba', 'pátria', 'orbe'],
        simple: ['chão', 'lugar', 'poeira'],
        narrative: ['poeira sob os pés', 'solo árido', 'reino'],
        antonyms: ['céu', 'mar', 'ar'],
    },
    mar: {
        grammarClass: 'Substantivo masculino',
        definition: 'Grande massa de água salgada que cobre parte do planeta.',
        pos: 'noun',
        general: ['oceano', 'maré', 'águas', 'abismo marinho'],
        formal: ['pélago', 'piélago', 'vagas'],
        simple: ['praia', 'oceano'],
        narrative: ['ondas espumantes', 'vastidão salgada', 'abismo azul'],
        antonyms: ['terra', 'deserto'],
    },
    sol: {
        grammarClass: 'Substantivo masculino',
        definition: 'Estrela luminosa que aquece e ilumina o dia.',
        pos: 'noun',
        general: ['astro', 'claridade', 'luz solar', 'calor'],
        formal: ['astro-rei', 'luminar'],
        simple: ['luz do dia', 'brilho'],
        narrative: ['disco dourado', 'clarão diurno', 'brasa celeste'],
        antonyms: ['lua', 'treva', 'noite'],
    },
    lua: {
        grammarClass: 'Substantivo feminino',
        definition: 'Satélite natural que brilha no céu noturno.',
        pos: 'noun',
        general: ['luar', 'astro noturno', 'crescente', 'cheia'],
        formal: ['selene', 'astro prateado'],
        simple: ['luar', 'luz da noite'],
        narrative: ['disco prateado', 'farol noturno', 'pálida luz'],
        antonyms: ['sol', 'dia'],
    },
    estrela: {
        grammarClass: 'Substantivo feminino',
        definition: 'Astro luminoso no céu noturno ou personalidade notável.',
        pos: 'noun',
        general: ['astro', 'constelação', 'luz distante', 'protagonista'],
        formal: ['luzeiro', 'astro cintilante'],
        simple: ['ponto de luz', 'astro'],
        narrative: ['centelha no céu', 'joia noturna'],
        antonyms: ['treva', 'sombra'],
    },
    floresta: {
        grammarClass: 'Substantivo feminino',
        definition: 'Extensão densa coberta por árvores e vegetação silvestre.',
        pos: 'noun',
        general: ['mata', 'bosque', 'selva', 'arvoredo', 'matagal'],
        formal: ['silva', 'arvoredo fechado'],
        simple: ['mato', 'bosque'],
        narrative: ['labirinto de copas', 'mata fechada', 'reino verde'],
        antonyms: ['deserto', 'clareira'],
    },
    estrada: {
        grammarClass: 'Substantivo feminino',
        definition: 'Via que liga lugares; caminho ou percurso.',
        pos: 'noun',
        general: ['caminho', 'trilha', 'via', 'rota', 'senda'],
        formal: ['itinerário', 'trajeto', 'rodovia'],
        simple: ['rua', 'pista', 'caminho'],
        narrative: ['fita de terra', 'rumo distante', 'trilha poeirenta'],
        antonyms: ['beco sem saída'],
    },
    montanha: {
        grammarClass: 'Substantivo feminino',
        definition: 'Grande elevação natural do terreno; pico ou serra.',
        pos: 'noun',
        general: ['monte', 'serra', 'pico', 'cume', 'cordilheira'],
        formal: ['maciço', 'elevação', 'promontório'],
        simple: ['morro', 'alto'],
        narrative: ['gigante de pedra', 'cume nevado'],
        antonyms: ['vale', 'planície', 'abismo'],
    },
    cidade: {
        grammarClass: 'Substantivo feminino',
        definition: 'Agrupamento urbano extenso com ruas, edifícios e habitantes.',
        pos: 'noun',
        general: ['metrópole', 'urbe', 'vila', 'município', 'povoado'],
        formal: ['centro urbano', 'cidadela'],
        simple: ['vila', 'localidade'],
        narrative: ['mar de telhados', 'muralhas urbanas', 'coração da urbe'],
        antonyms: ['campo', 'ermos', 'floresta'],
    },
    mundo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Conjunto da existência, sociedade humana ou planeta.',
        pos: 'noun',
        general: ['terra', 'universo', 'realidade', 'esfera', 'existência'],
        formal: ['cosmo', 'orbe', 'humanidade'],
        simple: ['gente', 'lugar', 'vida'],
        narrative: ['vasto reino', 'horizonte inteiro', 'teatro da existência'],
        antonyms: ['nada', 'vazio'],
    },
    rei: {
        grammarClass: 'Substantivo masculino',
        definition: 'Soberano de uma monarquia; líder supremo.',
        pos: 'noun',
        general: ['monarca', 'soberano', 'governante', 'imperador', 'senhor'],
        formal: ['majestade', 'regente', 'autocrata'],
        simple: ['chefe', 'governante'],
        narrative: ['portador da coroa', 'senhor do trono'],
        antonyms: ['súdito', 'servo'],
    },
    homem: {
        grammarClass: 'Substantivo masculino',
        definition: 'Ser humano adulto do sexo masculino ou a humanidade.',
        pos: 'noun',
        general: ['sujeito', 'indivíduo', 'rapaz', 'cavalheiro', 'mortal'],
        formal: ['varão', 'cidadão', 'mortal'],
        simple: ['cara', 'sujeito', 'pessoa'],
        narrative: ['figura masculina', 'estranho', 'caminhante'],
        antonyms: ['mulher'],
    },
    mulher: {
        grammarClass: 'Substantivo feminino',
        definition: 'Ser humano adulto do sexo feminino.',
        pos: 'noun',
        general: ['dama', 'moça', 'senhora', 'companheira'],
        formal: ['matrona', 'donzela', 'cidadã'],
        simple: ['moça', 'pessoa'],
        narrative: ['figura feminina', 'presença graciosa'],
        antonyms: ['homem'],
    },
    criança: {
        grammarClass: 'Substantivo feminino',
        definition: 'Pessoa nos primeiros anos de vida; infante.',
        pos: 'noun',
        general: ['menino', 'menina', 'infante', 'garoto', 'pequeno'],
        formal: ['menor', 'infante', 'púbere'],
        simple: ['guri', 'pequena'],
        narrative: ['pequeno ser', 'frágil figura'],
        antonyms: ['adulto', 'idoso'],
    },
    gesto: {
        grammarClass: 'Substantivo masculino',
        definition: 'Movimento expressivo do corpo, especialmente das mãos ou rosto.',
        pos: 'noun',
        general: ['movimento', 'sinal', 'aceno', 'ato', 'atitude'],
        formal: ['mímica', 'expressão', 'manifestação'],
        simple: ['sinal', 'movimento'],
        narrative: ['leve aceno', 'movimento contido', 'traço no ar'],
        antonyms: ['imobilidade'],
    },
    passo: {
        grammarClass: 'Substantivo masculino',
        definition: 'Movimento dos pés ao andar; etapa ou avanço.',
        pos: 'noun',
        general: ['pisada', 'marcha', 'etapa', 'avanço', 'andamento'],
        formal: ['passada', 'estágio', 'trâmite'],
        simple: ['andada', 'jeito'],
        narrative: ['eco da bota', 'passada firme', 'avanço cauteloso'],
        antonyms: ['parada', 'recuo'],
    },
    som: {
        grammarClass: 'Substantivo masculino',
        definition: 'Vibração audível; ruído, voz ou melodia.',
        pos: 'noun',
        general: ['ruído', 'eco', 'barulho', 'tom', 'melodia'],
        formal: ['acústica', 'sonoridade', 'timbre'],
        simple: ['barulho', 'voz'],
        narrative: ['murmúrio', 'ressoar', 'nota suspensa'],
        antonyms: ['silêncio', 'mudez'],
    },
    pressa: {
        grammarClass: 'Substantivo feminino',
        definition: 'Necessidade ou desejo de agir com rapidez; urgência.',
        pos: 'noun',
        general: ['urgência', 'rapidez', 'afobação', 'celeridade', 'ímpeto'],
        formal: ['premência', 'prontidão', 'precipitação'],
        simple: ['correria', 'rapidez'],
        narrative: ['frenesi', 'ímpeto apressado'],
        antonyms: ['calma', 'vagar', 'lentidão'],
    },
    devagar: {
        grammarClass: 'Advérbio',
        definition: 'Com pouca velocidade; de modo lento e pausado.',
        pos: 'adv',
        general: ['lentamente', 'pausadamente', 'vagarosamente', 'suavemente'],
        formal: ['morosamente', 'cautelosamente', 'gradualmente'],
        simple: ['sem pressa', 'aos poucos'],
        narrative: ['passo a passo', 'num ritmo sereno'],
        antonyms: ['depressa', 'rapidamente', 'velozmente'],
    },
    paz: {
        grammarClass: 'Substantivo feminino',
        definition: 'Ausência de conflito ou agitação; tranquilidade e harmonia.',
        pos: 'noun',
        general: ['calma', 'serenidade', 'sossego', 'harmonia', 'trégua'],
        formal: ['concórdia', 'quietude', 'placidez'],
        simple: ['sossego', 'descanso'],
        narrative: ['respiro tranquilo', 'porto calmo'],
        antonyms: ['guerra', 'caos', 'tumulto'],
    },
    guerra: {
        grammarClass: 'Substantivo feminino',
        definition: 'Conflito armado ou disputa intensa entre forças opostas.',
        pos: 'noun',
        general: ['conflito', 'batalha', 'combate', 'embate', 'luta'],
        formal: ['beligerância', 'contenda', 'hostilidades'],
        simple: ['briga', 'combate'],
        narrative: ['choque de lâminas', 'tempestade de ferro'],
        antonyms: ['paz', 'trégua', 'harmonia'],
    },
    luta: {
        grammarClass: 'Substantivo feminino',
        definition: 'Combate físico ou esforço intenso contra um obstáculo.',
        pos: 'noun',
        general: ['batalha', 'combate', 'embate', 'disputa', 'duelo'],
        formal: ['peleja', 'contenda', 'confronto'],
        simple: ['briga', 'esforço'],
        narrative: ['embate feroz', 'duelo cerrado'],
        antonyms: ['rendição', 'trégua', 'paz'],
    },
    vitória: {
        grammarClass: 'Substantivo feminino',
        definition: 'Sucesso obtido em combate, disputa ou desafio.',
        pos: 'noun',
        general: ['triunfo', 'conquista', 'êxito', 'sucesso', 'glória'],
        formal: ['laurel', 'supremacia', 'feito'],
        simple: ['ganho', 'acerto'],
        narrative: ['coroa do triunfo', 'dia vencido'],
        antonyms: ['derrota', 'fracasso'],
    },
    derrota: {
        grammarClass: 'Substantivo feminino',
        definition: 'Reves ou perda sofrida diante de um adversário ou dificuldade.',
        pos: 'noun',
        general: ['fracasso', 'queda', 'revés', 'perda', 'ruína'],
        formal: ['malogro', 'insucesso', 'capitulacão'],
        simple: ['perda', 'tombo'],
        narrative: ['sabor amargo da queda', 'bandeira arriada'],
        antonyms: ['vitória', 'triunfo', 'êxito'],
    },
    ódio: {
        grammarClass: 'Substantivo masculino',
        definition: 'Sentimento profundo de repulsa, rancor ou hostilidade.',
        pos: 'noun',
        general: ['rancor', 'repulsa', 'aversão', 'hostilidade', 'fúria'],
        formal: ['animosidade', 'execração', 'ojeriza'],
        simple: ['raiva', 'desprezo'],
        narrative: ['veneno no peito', 'rancor antigo'],
        antonyms: ['amor', 'afeto', 'perdão'],
    },
    surpresa: {
        grammarClass: 'Substantivo / Adjetivo',
        definition: 'Espanto diante de algo inesperado; acontecimento imprevisto.',
        pos: 'noun',
        general: ['espanto', 'assombro', 'pasmo', 'imprevisto', 'choque'],
        formal: ['estupefação', 'perplexidade', 'sobressalto'],
        simple: ['susto', 'novidade'],
        narrative: ['sobrancelhas erguidas', 'golpe inesperado'],
        antonyms: ['previsibilidade', 'rotina'],
    },
    dúvida: {
        grammarClass: 'Substantivo feminino',
        definition: 'Incerteza, hesitação ou questionamento sobre algo.',
        pos: 'noun',
        general: ['incerteza', 'hesitação', 'suspeita', 'vacilação', 'questão'],
        formal: ['perplexidade', 'ambiguidade', 'ceticismo'],
        simple: ['desconfiança', 'pergunta'],
        narrative: ['sombra na mente', 'pensamento dividido'],
        antonyms: ['certeza', 'convicção'],
    },
    lembrança: {
        grammarClass: 'Substantivo feminino',
        definition: 'Imagem ou registro conservado na memória; recordação.',
        pos: 'noun',
        general: ['memória', 'recordação', 'reminiscência', 'vestígio', 'eco'],
        formal: ['evocação', 'saudade', 'alusão'],
        simple: ['ideia antiga', 'recorrência'],
        narrative: ['eco do passado', 'retrato desbotado'],
        antonyms: ['esquecimento', 'amnésia'],
    },
    enfim: {
        grammarClass: 'Advérbio',
        definition: 'Finalmente, após longa espera ou sequência de fatos.',
        pos: 'adv',
        general: ['finalmente', 'afinal', 'por fim', 'ultimamente'],
        formal: ['por derradeiro', 'conclusivamente'],
        simple: ['no fim', 'até que enfim'],
        narrative: ['ao cabo da espera', 'por fim'],
        antonyms: ['inicialmente', 'primeiramente'],
    },
};
const IRREGULAR_VERBS = {
    ser: { inf: 'ser', pres3s: 'é', pres3p: 'são', pret1s: 'fui', pret3s: 'foi', pret3p: 'foram', imp3s: 'era', imp3p: 'eram', fut3s: 'será', fut3p: 'serão', cond3s: 'seria', cond3p: 'seriam', ger: 'sendo', part_ms: 'sido' },
    estar: { inf: 'estar', pres3s: 'está', pres3p: 'estão', pret1s: 'estive', pret3s: 'esteve', pret3p: 'estiveram', imp3s: 'estava', imp3p: 'estavam', fut3s: 'estará', fut3p: 'estarão', cond3s: 'estaria', cond3p: 'estariam', ger: 'estando', part_ms: 'estado' },
    ir: { inf: 'ir', pres3s: 'vai', pres3p: 'vão', pret1s: 'fui', pret3s: 'foi', pret3p: 'foram', imp3s: 'ia', imp3p: 'iam', fut3s: 'irá', fut3p: 'irão', cond3s: 'iria', cond3p: 'iriam', ger: 'indo', part_ms: 'ido' },
    ter: { inf: 'ter', pres3s: 'tem', pres3p: 'têm', pret1s: 'tive', pret3s: 'teve', pret3p: 'tiveram', imp3s: 'tinha', imp3p: 'tinham', fut3s: 'terá', fut3p: 'terão', cond3s: 'teria', cond3p: 'teriam', ger: 'tendo', part_ms: 'tido' },
    haver: { inf: 'haver', pres3s: 'há', pres3p: 'hão', pret1s: 'houve', pret3s: 'houve', pret3p: 'houveram', imp3s: 'havia', imp3p: 'haviam', fut3s: 'haverá', fut3p: 'haverão', cond3s: 'haveria', cond3p: 'haveriam', ger: 'havendo', part_ms: 'havido' },
    fazer: { inf: 'fazer', pres3s: 'faz', pres3p: 'fazem', pret1s: 'fiz', pret3s: 'fez', pret3p: 'fizeram', imp3s: 'fazia', imp3p: 'faziam', fut3s: 'fará', fut3p: 'farão', cond3s: 'faria', cond3p: 'fariam', ger: 'fazendo', part_ms: 'feito' },
    dizer: { inf: 'dizer', pres3s: 'diz', pres3p: 'dizem', pret1s: 'disse', pret3s: 'disse', pret3p: 'disseram', imp3s: 'dizia', imp3p: 'diziam', fut3s: 'dirá', fut3p: 'dirão', cond3s: 'diria', cond3p: 'diriam', ger: 'dizendo', part_ms: 'dito' },
    ver: { inf: 'ver', pres3s: 'vê', pres3p: 'veem', pret1s: 'vi', pret3s: 'viu', pret3p: 'viram', imp3s: 'via', imp3p: 'viam', fut3s: 'verá', fut3p: 'verão', cond3s: 'veria', cond3p: 'veriam', ger: 'vendo', part_ms: 'visto' },
    vir: { inf: 'vir', pres3s: 'vem', pres3p: 'vêm', pret1s: 'vim', pret3s: 'veio', pret3p: 'vieram', imp3s: 'vinha', imp3p: 'vinham', fut3s: 'virá', fut3p: 'virão', cond3s: 'viria', cond3p: 'viriam', ger: 'vindo', part_ms: 'vindo' },
    poder: { inf: 'poder', pres3s: 'pode', pres3p: 'podem', pret1s: 'pude', pret3s: 'pôde', pret3p: 'puderam', imp3s: 'podia', imp3p: 'podiam', fut3s: 'poderá', fut3p: 'poderão', cond3s: 'poderia', cond3p: 'poderiam', ger: 'podendo', part_ms: 'podido' },
    querer: { inf: 'querer', pres3s: 'quer', pres3p: 'querem', pret1s: 'quis', pret3s: 'quis', pret3p: 'quiseram', imp3s: 'queria', imp3p: 'queriam', fut3s: 'quererá', fut3p: 'quererão', cond3s: 'quereria', cond3p: 'quereriam', ger: 'querendo', part_ms: 'querido' },
    trazer: { inf: 'trazer', pres3s: 'traz', pres3p: 'trazem', pret1s: 'trouxe', pret3s: 'trouxe', pret3p: 'trouxeram', imp3s: 'trazia', imp3p: 'traziam', fut3s: 'trará', fut3p: 'trarão', cond3s: 'traria', cond3p: 'trariam', ger: 'trazendo', part_ms: 'trazido' },
    dar: { inf: 'dar', pres3s: 'dá', pres3p: 'dão', pret1s: 'dei', pret3s: 'deu', pret3p: 'deram', imp3s: 'dava', imp3p: 'davam', fut3s: 'dará', fut3p: 'darão', cond3s: 'daria', cond3p: 'dariam', ger: 'dando', part_ms: 'dado' },
    saber: { inf: 'saber', pres3s: 'sabe', pres3p: 'sabem', pret1s: 'soube', pret3s: 'soube', pret3p: 'souberam', imp3s: 'sabia', imp3p: 'sabiam', fut3s: 'saberá', fut3p: 'saberão', cond3s: 'saberia', cond3p: 'saberiam', ger: 'sabendo', part_ms: 'sabido' },
    pôr: { inf: 'pôr', pres3s: 'põe', pres3p: 'põem', pret1s: 'pus', pret3s: 'pôs', pret3p: 'puseram', imp3s: 'punha', imp3p: 'punham', fut3s: 'porá', fut3p: 'porão', cond3s: 'poria', cond3p: 'poriam', ger: 'pondo', part_ms: 'posto' },
    rir: { inf: 'rir', pres3s: 'ri', pres3p: 'riem', pret1s: 'ri', pret3s: 'riu', pret3p: 'riram', imp3s: 'ria', imp3p: 'riam', fut3s: 'rirá', fut3p: 'rirão', cond3s: 'riria', cond3p: 'ririam', ger: 'rindo', part_ms: 'rido' },
    sorrir: { inf: 'sorrir', pres3s: 'sorri', pres3p: 'sorriem', pret1s: 'sorri', pret3s: 'sorriu', pret3p: 'sorriram', imp3s: 'sorria', imp3p: 'sorriam', fut3s: 'sorrirá', fut3p: 'sorrirão', cond3s: 'sorriria', cond3p: 'sorririam', ger: 'sorrindo', part_ms: 'sorrido' },
    sair: { inf: 'sair', pres3s: 'sai', pres3p: 'saem', pret1s: 'saí', pret3s: 'saiu', pret3p: 'saíram', imp3s: 'saía', imp3p: 'saíam', fut3s: 'sairá', fut3p: 'sairão', cond3s: 'sairia', cond3p: 'sairiam', ger: 'saindo', part_ms: 'saído' },
    cair: { inf: 'cair', pres3s: 'cai', pres3p: 'caem', pret1s: 'caí', pret3s: 'caiu', pret3p: 'caíram', imp3s: 'caía', imp3p: 'caíam', fut3s: 'cairá', fut3p: 'cairão', cond3s: 'cairia', cond3p: 'cairiam', ger: 'caindo', part_ms: 'caído' },
    ouvir: { inf: 'ouvir', pres3s: 'ouve', pres3p: 'ouvem', pret1s: 'ouvi', pret3s: 'ouviu', pret3p: 'ouviram', imp3s: 'ouvia', imp3p: 'ouviam', fut3s: 'ouvirá', fut3p: 'ouvirão', cond3s: 'ouviria', cond3p: 'ouviriam', ger: 'ouvindo', part_ms: 'ouvido' },
    sentir: { inf: 'sentir', pres3s: 'sente', pres3p: 'sentem', pret1s: 'senti', pret3s: 'sentiu', pret3p: 'sentiram', imp3s: 'sentia', imp3p: 'sentiam', fut3s: 'sentirá', fut3p: 'sentirão', cond3s: 'sentiria', cond3p: 'sentiriam', ger: 'sentindo', part_ms: 'sentido' },
    seguir: { inf: 'seguir', pres3s: 'segue', pres3p: 'seguem', pret1s: 'segui', pret3s: 'seguiu', pret3p: 'seguiram', imp3s: 'seguia', imp3p: 'seguiam', fut3s: 'seguirá', fut3p: 'seguirão', cond3s: 'seguiria', cond3p: 'seguiriam', ger: 'seguindo', part_ms: 'seguido' },
    fugir: { inf: 'fugir', pres3s: 'foge', pres3p: 'fogem', pret1s: 'fugi', pret3s: 'fugiu', pret3p: 'fugiram', imp3s: 'fugia', imp3p: 'fugiam', fut3s: 'fugirá', fut3p: 'fugirão', cond3s: 'fugiria', cond3p: 'fugiriam', ger: 'fugindo', part_ms: 'fugido' },
    descobrir: { inf: 'descobrir', pres3s: 'descobre', pres3p: 'descobrem', pret1s: 'descobri', pret3s: 'descobriu', pret3p: 'descobriram', imp3s: 'descobria', imp3p: 'descobriam', fut3s: 'descobrirá', fut3p: 'descobrirão', cond3s: 'descobriria', cond3p: 'descobririam', ger: 'descobrindo', part_ms: 'descoberto' },
    abrir: { inf: 'abrir', pres3s: 'abre', pres3p: 'abrem', pret1s: 'abri', pret3s: 'abriu', pret3p: 'abriram', imp3s: 'abria', imp3p: 'abriam', fut3s: 'abrirá', fut3p: 'abrirão', cond3s: 'abriria', cond3p: 'abririam', ger: 'abrindo', part_ms: 'aberto' },
    pedir: { inf: 'pedir', pres3s: 'pede', pres3p: 'pedem', pret1s: 'pedi', pret3s: 'pediu', pret3p: 'pediram', imp3s: 'pedia', imp3p: 'pediam', fut3s: 'pedirá', fut3p: 'pedirão', cond3s: 'pediria', cond3p: 'pediriam', ger: 'pedindo', part_ms: 'pedido' },
    perder: { inf: 'perder', pres3s: 'perde', pres3p: 'perdem', pret1s: 'perdi', pret3s: 'perdeu', pret3p: 'perderam', imp3s: 'perdia', imp3p: 'perdiam', fut3s: 'perderá', fut3p: 'perderão', cond3s: 'perderia', cond3p: 'perderiam', ger: 'perdendo', part_ms: 'perdido' },
    manter: { inf: 'manter', pres3s: 'mantém', pres3p: 'mantêm', pret1s: 'mantive', pret3s: 'manteve', pret3p: 'mantiveram', imp3s: 'mantinha', imp3p: 'mantinham', fut3s: 'manterá', fut3p: 'manterão', cond3s: 'manteria', cond3p: 'manteriam', ger: 'mantendo', part_ms: 'mantido' },
    conter: { inf: 'conter', pres3s: 'contém', pres3p: 'contêm', pret1s: 'contive', pret3s: 'conteve', pret3p: 'contiveram', imp3s: 'continha', imp3p: 'continham', fut3s: 'conterá', fut3p: 'conterão', cond3s: 'conteria', cond3p: 'conteriam', ger: 'contendo', part_ms: 'contido' },
    escrever: { inf: 'escrever', pres3s: 'escreve', pres3p: 'escrevem', pret1s: 'escrevi', pret3s: 'escreveu', pret3p: 'escreveram', imp3s: 'escrevia', imp3p: 'escreviam', fut3s: 'escreverá', fut3p: 'escreverão', cond3s: 'escreveria', cond3p: 'escreveriam', ger: 'escrevendo', part_ms: 'escrito' },
};
const IRREGULAR_REVERSE_INDEX = new Map();
for (const [lemma, forms] of Object.entries(IRREGULAR_VERBS)) {
    for (const [tag, surface] of Object.entries(forms)) {
        if (surface && !IRREGULAR_REVERSE_INDEX.has(surface)) {
            IRREGULAR_REVERSE_INDEX.set(surface, { lemma, tag: tag });
        }
    }
}
function normalizeVerbStemForPreterite1s(stem, conj) {
    if (conj === 'ar') {
        if (stem.endsWith('c'))
            return stem.slice(0, -1) + 'qu';
        if (stem.endsWith('g'))
            return stem.slice(0, -1) + 'gu';
        if (stem.endsWith('ç'))
            return stem.slice(0, -1) + 'c';
    }
    return stem;
}
function unnormalizeStemFromPreterite1s(stem) {
    const out = [stem];
    if (stem.endsWith('qu'))
        out.push(stem.slice(0, -2) + 'c');
    if (stem.endsWith('gu'))
        out.push(stem.slice(0, -2) + 'g');
    if (stem.endsWith('c'))
        out.push(stem.slice(0, -1) + 'ç');
    return out;
}
export function conjugatePortugueseVerb(infinitive, tag) {
    const lower = infinitive.trim().toLowerCase();
    if (!lower)
        return infinitive;
    // Handle reflexive verbs like "esconder-se", "precipitar-se"
    const refMatch = lower.match(/^([a-záàâãéêíóôõúç]+)-(se|me|te|nos)$/i);
    if (refMatch) {
        return `${conjugatePortugueseVerb(refMatch[1], tag)}-${refMatch[2]}`;
    }
    const irreg = IRREGULAR_VERBS[lower];
    if (irreg && irreg[tag])
        return irreg[tag];
    if (tag === 'inf')
        return lower;
    const match = lower.match(/^(.+)(ar|er|ir)$/);
    if (!match)
        return lower;
    const stem = match[1];
    const conj = match[2];
    if (conj === 'ar') {
        switch (tag) {
            case 'pres3s': return `${stem}a`;
            case 'pres3p': return `${stem}am`;
            case 'pret1s': return `${normalizeVerbStemForPreterite1s(stem, 'ar')}ei`;
            case 'pret3s': return `${stem}ou`;
            case 'pret3p': return `${stem}aram`;
            case 'imp3s': return `${stem}ava`;
            case 'imp3p': return `${stem}avam`;
            case 'fut3s': return `${lower}á`;
            case 'fut3p': return `${lower}ão`;
            case 'cond3s': return `${lower}ia`;
            case 'cond3p': return `${lower}iam`;
            case 'ger': return `${stem}ando`;
            case 'part_ms': return `${stem}ado`;
        }
    }
    else if (conj === 'er') {
        switch (tag) {
            case 'pres3s': return `${stem}e`;
            case 'pres3p': return `${stem}em`;
            case 'pret1s': return `${stem}i`;
            case 'pret3s': return `${stem}eu`;
            case 'pret3p': return `${stem}eram`;
            case 'imp3s': return `${stem}ia`;
            case 'imp3p': return `${stem}iam`;
            case 'fut3s': return `${lower}á`;
            case 'fut3p': return `${lower}ão`;
            case 'cond3s': return `${lower}ia`;
            case 'cond3p': return `${lower}iam`;
            case 'ger': return `${stem}endo`;
            case 'part_ms': return `${stem}ido`;
        }
    }
    else {
        switch (tag) {
            case 'pres3s': return `${stem}e`;
            case 'pres3p': return `${stem}em`;
            case 'pret1s': return `${stem}i`;
            case 'pret3s': return `${stem}iu`;
            case 'pret3p': return `${stem}iram`;
            case 'imp3s': return `${stem}ia`;
            case 'imp3p': return `${stem}iam`;
            case 'fut3s': return `${lower}á`;
            case 'fut3p': return `${lower}ão`;
            case 'cond3s': return `${lower}ia`;
            case 'cond3p': return `${lower}iam`;
            case 'ger': return `${stem}indo`;
            case 'part_ms': return `${stem}ido`;
        }
    }
}
function analyzeVerbToken(clean) {
    const results = [];
    const pushUnique = (lemma, tag) => {
        if (!results.some((r) => r.lemma === lemma && r.tag === tag)) {
            results.push({ lemma, tag });
        }
    };
    // Strip optional clitic like "esgueirou-se"
    const baseWord = clean.replace(/-(se|me|te|nos)$/i, '');
    const irregHit = IRREGULAR_REVERSE_INDEX.get(baseWord);
    if (irregHit) {
        pushUnique(irregHit.lemma, irregHit.tag);
    }
    if (/(ar|er|ir)$/.test(baseWord) && baseWord.length > 3) {
        pushUnique(baseWord, 'inf');
    }
    const suffixMap = [
        { suffix: 'ariam', infEndings: ['ar'], tag: 'cond3p', minLen: 7 },
        { suffix: 'eriam', infEndings: ['er'], tag: 'cond3p', minLen: 7 },
        { suffix: 'iriam', infEndings: ['ir'], tag: 'cond3p', minLen: 7 },
        { suffix: 'aria', infEndings: ['ar'], tag: 'cond3s', minLen: 6 },
        { suffix: 'eria', infEndings: ['er'], tag: 'cond3s', minLen: 6 },
        { suffix: 'iria', infEndings: ['ir'], tag: 'cond3s', minLen: 6 },
        { suffix: 'arão', infEndings: ['ar'], tag: 'fut3p', minLen: 6 },
        { suffix: 'erão', infEndings: ['er'], tag: 'fut3p', minLen: 6 },
        { suffix: 'irão', infEndings: ['ir'], tag: 'fut3p', minLen: 6 },
        { suffix: 'ará', infEndings: ['ar'], tag: 'fut3s', minLen: 5 },
        { suffix: 'erá', infEndings: ['er'], tag: 'fut3s', minLen: 5 },
        { suffix: 'irá', infEndings: ['ir'], tag: 'fut3s', minLen: 5 },
        { suffix: 'avam', infEndings: ['ar'], tag: 'imp3p', minLen: 6 },
        { suffix: 'ava', infEndings: ['ar'], tag: 'imp3s', minLen: 5 },
        { suffix: 'aram', infEndings: ['ar'], tag: 'pret3p', minLen: 6 },
        { suffix: 'eram', infEndings: ['er'], tag: 'pret3p', minLen: 6 },
        { suffix: 'iram', infEndings: ['ir'], tag: 'pret3p', minLen: 6 },
        { suffix: 'ando', infEndings: ['ar'], tag: 'ger', minLen: 6 },
        { suffix: 'endo', infEndings: ['er'], tag: 'ger', minLen: 6 },
        { suffix: 'indo', infEndings: ['ir'], tag: 'ger', minLen: 6 },
        { suffix: 'iam', infEndings: ['er', 'ir'], tag: 'imp3p', minLen: 5 },
        { suffix: 'ia', infEndings: ['er', 'ir'], tag: 'imp3s', minLen: 4 },
        { suffix: 'ou', infEndings: ['ar'], tag: 'pret3s', minLen: 4 },
        { suffix: 'eu', infEndings: ['er'], tag: 'pret3s', minLen: 4 },
        { suffix: 'iu', infEndings: ['ir'], tag: 'pret3s', minLen: 4 },
        { suffix: 'ado', infEndings: ['ar'], tag: 'part_ms', minLen: 5 },
        { suffix: 'ido', infEndings: ['er', 'ir'], tag: 'part_ms', minLen: 5 },
        { suffix: 'ei', infEndings: ['ar'], tag: 'pret1s', minLen: 4 },
        { suffix: 'am', infEndings: ['ar'], tag: 'pres3p', minLen: 4 },
        { suffix: 'em', infEndings: ['er', 'ir'], tag: 'pres3p', minLen: 4 },
        { suffix: 'a', infEndings: ['ar'], tag: 'pres3s', minLen: 4 },
        { suffix: 'e', infEndings: ['er', 'ir'], tag: 'pres3s', minLen: 4 },
    ];
    for (const rule of suffixMap) {
        if (baseWord.length >= rule.minLen && baseWord.endsWith(rule.suffix)) {
            const rawStem = baseWord.slice(0, -rule.suffix.length);
            const stems = rule.tag === 'pret1s' ? unnormalizeStemFromPreterite1s(rawStem) : [rawStem];
            for (const s of stems) {
                if (s.length < 2)
                    continue;
                for (const end of rule.infEndings) {
                    pushUnique(`${s}${end}`, rule.tag);
                }
            }
        }
    }
    return results;
}
function inflectNominalWord(word, tag) {
    const lower = word.trim().toLowerCase();
    if (!lower || lower.includes(' '))
        return word;
    if (tag === 'masc_s')
        return lower;
    // Handle feminine singular
    if (tag === 'fem_s') {
        if (lower.endsWith('o'))
            return lower.slice(0, -1) + 'a';
        if (lower.endsWith('ão'))
            return lower.slice(0, -2) + 'ona';
        if (lower.endsWith('ês'))
            return lower.slice(0, -2) + 'esa';
        return lower; // invariant (e.g. triste, forte, feliz, simples)
    }
    // Handle masculine / invariant plural
    const pluralize = (base) => {
        if (base.endsWith('s') || base.endsWith('x'))
            return base;
        if (base.endsWith('ão'))
            return base.slice(0, -2) + 'ões';
        if (base.endsWith('al') || base.endsWith('el') || base.endsWith('ol') || base.endsWith('ul')) {
            return base.slice(0, -1) + 'is';
        }
        if (base.endsWith('il'))
            return base.slice(0, -1) + 's';
        if (base.endsWith('m'))
            return base.slice(0, -1) + 'ns';
        if (base.endsWith('r') || base.endsWith('z'))
            return `${base}es`;
        return `${base}s`;
    };
    if (tag === 'masc_p' || tag === 'inv_p') {
        return pluralize(lower);
    }
    if (tag === 'fem_p') {
        const fem = inflectNominalWord(lower, 'fem_s');
        return pluralize(fem);
    }
    return lower;
}
function detectNominalVariants(clean) {
    const out = [];
    if (clean.includes(' ') || clean.length < 3)
        return out;
    if (clean.endsWith('ões') && clean.length > 4) {
        out.push({ base: clean.slice(0, -3) + 'ão', tag: 'masc_p' });
    }
    if (clean.endsWith('ães') && clean.length > 4) {
        out.push({ base: clean.slice(0, -3) + 'ão', tag: 'masc_p' });
    }
    if (clean.endsWith('ãos') && clean.length > 4) {
        out.push({ base: clean.slice(0, -3) + 'ão', tag: 'masc_p' });
    }
    if (clean.endsWith('ais') && clean.length > 4) {
        out.push({ base: clean.slice(0, -2) + 'l', tag: 'inv_p' });
    }
    if (clean.endsWith('éis') && clean.length > 4) {
        out.push({ base: clean.slice(0, -3) + 'el', tag: 'inv_p' });
    }
    if (clean.endsWith('óis') && clean.length > 4) {
        out.push({ base: clean.slice(0, -3) + 'ol', tag: 'inv_p' });
    }
    if (clean.endsWith('ns') && clean.length > 3) {
        out.push({ base: clean.slice(0, -2) + 'm', tag: 'masc_p' });
    }
    if (clean.endsWith('es') && clean.length > 4) {
        out.push({ base: clean.slice(0, -2), tag: 'inv_p' });
        out.push({ base: clean.slice(0, -1), tag: 'inv_p' });
    }
    if (clean.endsWith('as') && clean.length > 4) {
        out.push({ base: clean.slice(0, -2) + 'o', tag: 'fem_p' });
        out.push({ base: clean.slice(0, -1), tag: 'fem_p' });
    }
    if (clean.endsWith('os') && clean.length > 4) {
        out.push({ base: clean.slice(0, -1), tag: 'masc_p' });
    }
    if (clean.endsWith('is') && clean.length > 4) {
        out.push({ base: clean.slice(0, -1) + 'l', tag: 'inv_p' });
    }
    if (clean.endsWith('s') && clean.length > 3) {
        out.push({ base: clean.slice(0, -1), tag: 'inv_p' });
    }
    if (clean.endsWith('íssima') && clean.length > 7) {
        out.push({ base: clean.slice(0, -6) + 'o', tag: 'fem_s' });
    }
    if (clean.endsWith('íssimo') && clean.length > 7) {
        out.push({ base: clean.slice(0, -6) + 'o', tag: 'masc_s' });
    }
    if (clean.endsWith('a') && clean.length > 3) {
        out.push({ base: clean.slice(0, -1) + 'o', tag: 'fem_s' });
    }
    return out;
}
/**
 * Checks whether a single Portuguese word looks phonotactically plausible
 * (prevents gibberish like "zxqvkjplm" or "zxqvkjplmmente" from getting fabricated fallback synonyms).
 */
export function isPlausiblePortugueseWord(word) {
    const clean = word.trim().toLowerCase();
    if (!clean || clean.includes(' '))
        return false;
    if (!/^[a-záàâãéêíóôõúüç-]+$/i.test(clean))
        return false;
    const lettersOnly = clean.replace(/-/g, '');
    if (lettersOnly.length < 2)
        return false;
    const vowelCount = (lettersOnly.match(/[aáàâãeéêiíoóôõuúü]/g) || []).length;
    if (vowelCount === 0)
        return false;
    // Reject impossible consonant clusters or foreign gibberish combinations
    if (/[bcdfghjklmnpqrstvwxyzç]{4,}/i.test(lettersOnly))
        return false;
    if (/q[^u]|zx|xq|vk|kj|jp|plm|kw|wq/i.test(lettersOnly))
        return false;
    if (/[kwy]/i.test(lettersOnly) && lettersOnly.length > 4)
        return false;
    return true;
}
function findEntryWithMorphology(clean) {
    const direct = PT_LITERARY_THESAURUS[clean];
    if (direct) {
        let verbTag;
        if (direct.pos === 'verb') {
            verbTag = direct.verbForm ?? 'inf';
        }
        return { entry: direct, verbTag };
    }
    // 1. Try verb morphology (inflections like "caminhavam", "olharam", "pensando", etc.)
    const verbAnalyses = analyzeVerbToken(clean);
    for (const va of verbAnalyses) {
        const infEntry = PT_LITERARY_THESAURUS[va.lemma];
        if (infEntry && infEntry.pos === 'verb') {
            return { entry: infEntry, verbTag: va.tag };
        }
        const pret3s = conjugatePortugueseVerb(va.lemma, 'pret3s');
        const pretEntry = PT_LITERARY_THESAURUS[pret3s];
        if (pretEntry && pretEntry.pos === 'verb') {
            return { entry: pretEntry, verbTag: va.tag };
        }
    }
    // 2. Try nominal / adjectival gender & number variants (e.g. "melancólicas", "antigas", "sombras")
    const nomVariants = detectNominalVariants(clean);
    for (const nv of nomVariants) {
        const entry = PT_LITERARY_THESAURUS[nv.base];
        if (entry && entry.pos !== 'verb') {
            return { entry, nominalTag: nv.tag };
        }
    }
    return undefined;
}
function inflectCandidateForMatch(candidate, matched) {
    const trimmed = candidate.trim();
    if (!trimmed)
        return trimmed;
    if (matched.verbTag && matched.entry.pos === 'verb') {
        const sourceVerbForm = matched.entry.verbForm ?? 'inf';
        if (matched.verbTag === sourceVerbForm) {
            return trimmed;
        }
        // Single verb or reflexive verb like "esconder-se" -> conjugate directly
        const singleVerbMatch = trimmed.match(/^([a-záàâãéêíóôõúç]+(?:-(?:se|me|te|nos))?)$/i);
        if (singleVerbMatch) {
            const analyses = analyzeVerbToken(singleVerbMatch[1]);
            const chosen = analyses.find((a) => a.tag === sourceVerbForm) ||
                analyses.find((a) => a.tag === 'inf') ||
                analyses[0];
            if (chosen) {
                const conjugated = conjugatePortugueseVerb(chosen.lemma, matched.verbTag);
                const clitic = trimmed.match(/-(se|me|te|nos)$/i);
                if (clitic && !conjugated.endsWith(`-${clitic[1]}`)) {
                    return `${conjugated}-${clitic[1]}`;
                }
                return conjugated;
            }
        }
        // Two-word verb + particle/object like "ir a pé" -> conjugate leading verb if infinitive
        const firstSpace = trimmed.indexOf(' ');
        if (firstSpace > 0) {
            const head = trimmed.slice(0, firstSpace);
            const tail = trimmed.slice(firstSpace);
            const headAnalyses = analyzeVerbToken(head);
            const headHit = headAnalyses.find((a) => a.tag === sourceVerbForm) || headAnalyses[0];
            if (headHit) {
                return `${conjugatePortugueseVerb(headHit.lemma, matched.verbTag)}${tail}`;
            }
        }
        return trimmed;
    }
    if (matched.nominalTag && (matched.entry.pos === 'adj' || matched.entry.pos === 'noun')) {
        if (!trimmed.includes(' ')) {
            return inflectNominalWord(trimmed, matched.nominalTag);
        }
    }
    return trimmed;
}
function buildDynamicAdverbEntry(clean, rawWord) {
    if (clean.includes(' ') || !clean.endsWith('mente') || clean.length <= 7)
        return null;
    if (!isPlausiblePortugueseWord(clean))
        return null;
    const baseRaw = clean.slice(0, -5);
    if (!isPlausiblePortugueseWord(baseRaw))
        return null;
    // Map feminine adjective stem back to masculine if needed (e.g. "rapidamente" -> "rápido", "claramente" -> "claro")
    const baseCandidates = [baseRaw];
    if (baseRaw.endsWith('a')) {
        baseCandidates.push(baseRaw.slice(0, -1) + 'o');
    }
    for (const cand of baseCandidates) {
        const baseEntry = PT_LITERARY_THESAURUS[cand];
        if (baseEntry) {
            return {
                word: rawWord.trim(),
                grammarClass: 'Advérbio de modo (-mente)',
                definition: `De maneira ${baseRaw}. Em ficção, muitas vezes pode ser substituído por uma locução ou verbo específico.`,
                contextual: [
                    `com ${baseRaw}`,
                    `de forma ${baseRaw}`,
                    ...baseEntry.general.slice(0, 3).map((g) => (g.endsWith('o') ? `${g.slice(0, -1)}amente` : `com ${g}`)),
                ].slice(0, 6),
                formal: [`de maneira ${baseRaw}`, ...baseEntry.formal.slice(0, 2).map((f) => `com ${f}`)],
                simple: [`com ${baseRaw}`],
                narrative: [`de modo ${baseRaw}`],
                antonyms: baseEntry.antonyms.slice(0, 3).map((a) => (a.endsWith('o') ? `${a.slice(0, -1)}amente` : `sem ${baseRaw}`)),
            };
        }
    }
    return {
        word: rawWord.trim(),
        grammarClass: 'Advérbio de modo (-mente)',
        definition: `Indica o modo associado a "${baseRaw}". Em ficção, muitas vezes pode ser substituído por uma locução ou verbo específico.`,
        contextual: [`com ${baseRaw}`, `de forma ${baseRaw}`],
        formal: [`de maneira ${baseRaw}`],
        simple: [`com ${baseRaw}`],
        narrative: [`de modo ${baseRaw}`],
        antonyms: [],
    };
}
/**
 * Preserves the capitalization pattern and leading/trailing punctuation of `original`
 * when substituting `replacement`.
 */
export function applyReplacementPreservingCase(original, replacement) {
    if (!original || !replacement)
        return replacement;
    const leadMatch = original.match(/^([^\p{L}\p{N}]+)/u);
    const trailMatch = original.match(/([^\p{L}\p{N}]+)$/u);
    const lead = leadMatch ? leadMatch[1] : '';
    const trail = trailMatch ? trailMatch[1] : '';
    const coreOrig = original.slice(lead.length, original.length - trail.length);
    const coreRep = replacement.trim();
    if (!coreOrig || !coreRep)
        return `${lead}${coreRep}${trail}`;
    let cased = coreRep;
    if (coreOrig.length > 1 && coreOrig === coreOrig.toUpperCase()) {
        cased = coreRep.toUpperCase();
    }
    else if (coreOrig[0] === coreOrig[0].toUpperCase() && coreOrig[0] !== coreOrig[0].toLowerCase()) {
        cased = coreRep.charAt(0).toUpperCase() + coreRep.slice(1);
    }
    return `${lead}${cased}${trail}`;
}
export function lookupSynonyms(rawWord, sentenceContext = '') {
    const clean = rawWord.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
    if (!clean)
        return null;
    const matched = findEntryWithMorphology(clean);
    if (!matched) {
        return buildDynamicAdverbEntry(clean, rawWord);
    }
    const { entry } = matched;
    const ctxLower = sentenceContext.toLowerCase();
    let contextual = [...entry.general];
    if (entry.contextHints) {
        for (const hint of entry.contextHints) {
            if (hint.keywords.some((kw) => ctxLower.includes(kw))) {
                contextual = Array.from(new Set([...hint.preferred, ...contextual]));
            }
        }
    }
    const mapAndFilter = (list) => {
        const out = [];
        const seen = new Set();
        for (const rawItem of list) {
            const inflected = inflectCandidateForMatch(rawItem, matched);
            const norm = inflected.toLowerCase();
            if (norm && norm !== clean && !seen.has(norm)) {
                seen.add(norm);
                out.push(inflected);
            }
        }
        return out;
    };
    return {
        word: rawWord.trim(),
        grammarClass: entry.grammarClass,
        definition: entry.definition,
        contextual: mapAndFilter(contextual).slice(0, 8),
        formal: mapAndFilter(entry.formal),
        simple: mapAndFilter(entry.simple),
        narrative: mapAndFilter(entry.narrative),
        antonyms: mapAndFilter(entry.antonyms),
    };
}
// Client-side session cache for universal backend lookups
const remoteSynonymCache = new Map();
/**
 * Universal Portuguese (pt-BR) synonym lookup for ANY single word or multi-word expression.
 * Uses the local literary thesaurus first (instant) and queries `/api/synonyms/lookup`
 * for any term outside the local catalog. Never fabricates synonyms when none exist.
 */
export async function lookupSynonymsAsync(rawTerm, sentenceContext = '') {
    const clean = rawTerm.trim();
    if (!clean) {
        return { result: null, source: 'none', message: 'Selecione ou digite uma palavra ou expressão.' };
    }
    const local = lookupSynonyms(clean, sentenceContext);
    if (local) {
        return { result: local, source: 'local' };
    }
    // Reject single-word obvious gibberish locally before even hitting network
    if (!clean.includes(' ') && !isPlausiblePortugueseWord(clean)) {
        return {
            result: null,
            source: 'none',
            message: `Nenhum sinônimo confiável encontrado para "${clean}".`,
        };
    }
    const cacheKey = `${clean.toLowerCase()}::${sentenceContext.trim().slice(0, 140).toLowerCase()}`;
    if (remoteSynonymCache.has(cacheKey)) {
        const cached = remoteSynonymCache.get(cacheKey) ?? null;
        return {
            result: cached,
            source: cached ? 'remote' : 'none',
            message: cached ? undefined : `Nenhum sinônimo confiável encontrado para "${clean}".`,
        };
    }
    try {
        const res = await fetch('/api/synonyms/lookup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                term: clean,
                sentenceContext: sentenceContext.trim().slice(0, 320),
            }),
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            return {
                result: null,
                source: 'none',
                message: errData.error || `Não foi possível consultar sinônimos para "${clean}".`,
            };
        }
        const data = (await res.json());
        if (data.found && data.result) {
            remoteSynonymCache.set(cacheKey, data.result);
            return { result: data.result, source: 'remote' };
        }
        remoteSynonymCache.set(cacheKey, null);
        return {
            result: null,
            source: 'none',
            message: data.message || `Nenhum sinônimo confiável encontrado para "${clean}".`,
        };
    }
    catch {
        return {
            result: null,
            source: 'none',
            message: `Não foi possível consultar a base lexical para "${clean}" no momento.`,
        };
    }
}
