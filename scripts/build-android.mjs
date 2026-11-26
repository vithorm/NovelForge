import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const androidDir = path.join(projectRoot, 'android');
const outputDir = path.join(projectRoot, 'release-android');

const args = new Set(process.argv.slice(2));
const isRelease = args.has('--release');
const skipSync = args.has('--skip-sync');
const isWin = process.platform === 'win32';

function logHeader(title) {
  console.log('\n============================================================');
  console.log(`  ${title}`);
  console.log('============================================================\n');
}

function fail(message, hint) {
  console.error(`\n[ERRO] ${message}`);
  if (hint) {
    console.error(`[DICA] ${hint}`);
  }
  process.exit(1);
}

function runStep(label, command, commandArgs, cwd = projectRoot, extraEnv = {}) {
  console.log(`\n> ${label}`);
  const result = spawnSync(command, commandArgs, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) {
    fail(`Falha ao executar "${command}": ${result.error.message}`);
  }
  if (typeof result.status === 'number' && result.status !== 0) {
    fail(`A etapa "${label}" terminou com codigo ${result.status}.`);
  }
}

function detectJavaVersion() {
  const res = spawnSync('java', ['-version'], {
    encoding: 'utf8',
    shell: isWin,
  });
  if (res.error || res.status !== 0) {
    return null;
  }
  const output = `${res.stdout || ''}\n${res.stderr || ''}`;
  const match = output.match(/version\s+"(\d+)(?:\.(\d+))?/i);
  if (!match) return { major: 0, raw: output.trim().split('\n')[0] || 'desconhecida' };
  const major = Number(match[1]) === 1 && match[2] ? Number(match[2]) : Number(match[1]);
  return { major, raw: output.trim().split('\n')[0] };
}

function detectAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    isWin && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : null,
    process.env.HOME ? path.join(process.env.HOME, 'Android', 'Sdk') : null,
    process.env.HOME ? path.join(process.env.HOME, 'Library', 'Android', 'sdk') : null,
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }

  const localPropsPath = path.join(androidDir, 'local.properties');
  if (fs.existsSync(localPropsPath)) {
    const content = fs.readFileSync(localPropsPath, 'utf8');
    const sdkLine = content.match(/^sdk\.dir=(.+)$/m);
    if (sdkLine?.[1]) {
      const normalized = sdkLine[1].trim().replace(/\\\\/g, '\\').replace(/\\:/g, ':');
      if (fs.existsSync(normalized)) return normalized;
    }
  }

  return null;
}

function parsePropertiesFile(filePath) {
  const map = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    map[key] = value;
  }
  return map;
}

function validateReleaseSigning() {
  const propsPath = path.join(androidDir, 'keystore.properties');
  let storeFile = process.env.NOVELFORGE_KEYSTORE_PATH || '';
  let storePassword = process.env.NOVELFORGE_KEYSTORE_PASSWORD || '';
  let keyAlias = process.env.NOVELFORGE_KEY_ALIAS || '';
  let keyPassword = process.env.NOVELFORGE_KEY_PASSWORD || '';

  if (fs.existsSync(propsPath)) {
    const props = parsePropertiesFile(propsPath);
    storeFile = storeFile || props.storeFile || '';
    storePassword = storePassword || props.storePassword || '';
    keyAlias = keyAlias || props.keyAlias || '';
    keyPassword = keyPassword || props.keyPassword || '';
  }

  if (!storeFile || !storePassword || !keyAlias || !keyPassword) {
    fail(
      'Assinatura de release nao configurada.',
      'Crie android/keystore.properties (veja BUILD_ANDROID.md) ou defina NOVELFORGE_KEYSTORE_PATH, NOVELFORGE_KEYSTORE_PASSWORD, NOVELFORGE_KEY_ALIAS e NOVELFORGE_KEY_PASSWORD. Para gerar um APK de testes agora, execute sem --release.'
    );
  }

  const resolvedKeystore = path.isAbsolute(storeFile)
    ? storeFile
    : path.resolve(androidDir, storeFile);

  if (!fs.existsSync(resolvedKeystore)) {
    fail(
      `Arquivo keystore nao encontrado em: ${resolvedKeystore}`,
      'Verifique o caminho em storeFile (android/keystore.properties) ou NOVELFORGE_KEYSTORE_PATH.'
    );
  }
}

logHeader(
  isRelease
    ? 'NovelForge Android - Build de Release Assinado (.apk)'
    : 'NovelForge Android - Build Debug Instalavel (.apk)'
);

if (!fs.existsSync(path.join(projectRoot, 'capacitor.config.ts'))) {
  fail('capacitor.config.ts nao encontrado na raiz do projeto.');
}

if (!fs.existsSync(androidDir)) {
  fail(
    'Pasta android/ nao encontrada.',
    'Execute "npx cap add android" na raiz do projeto antes de compilar o APK.'
  );
}

const javaInfo = detectJavaVersion();
if (!javaInfo) {
  fail(
    'Java JDK nao encontrado no PATH.',
    'Instale o Java JDK 17 ou 21 (ex: Eclipse Temurin / Android Studio JBR) e configure JAVA_HOME. Consulte BUILD_ANDROID.md.'
  );
}
if (javaInfo.major > 0 && javaInfo.major < 17) {
  fail(
    `Java JDK ${javaInfo.major} detectado, mas o Capacitor 8 / Android Gradle requer JDK 17 ou superior.`,
    'Atualize para JDK 17 ou 21 e ajuste JAVA_HOME.'
  );
}
console.log(`[OK] Java detectado: ${javaInfo.raw}`);

const androidSdk = detectAndroidSdk();
if (!androidSdk) {
  fail(
    'Android SDK nao encontrado.',
    'Instale o Android Studio / Android SDK e defina a variavel de ambiente ANDROID_HOME (ex: C:\\Users\\SEU_USUARIO\\AppData\\Local\\Android\\Sdk). Consulte BUILD_ANDROID.md.'
  );
}
console.log(`[OK] Android SDK detectado: ${androidSdk}`);

if (isRelease) {
  validateReleaseSigning();
  console.log('[OK] Configuracao de keystore de release validada.');
}

if (!skipSync) {
  runStep('[1/3] Compilando aplicacao web + dicionario pt-BR + SQLite WASM...', 'npm', ['run', 'build']);
  runStep('[2/3] Sincronizando assets e plugins nativos com Capacitor Android...', 'npx', [
    'cap',
    'sync',
    'android',
  ]);
} else {
  console.log('[INFO] Pulando build web/sync (--skip-sync).');
}

const gradleWrapper = isWin ? path.join(androidDir, 'gradlew.bat') : path.join(androidDir, 'gradlew');
if (!fs.existsSync(gradleWrapper)) {
  fail(`Gradle wrapper nao encontrado em ${gradleWrapper}.`);
}

if (!isWin) {
  try {
    fs.chmodSync(gradleWrapper, 0o755);
  } catch {
    // Ignore permission errors on read-only filesystems
  }
}

const gradleTask = isRelease ? 'assembleRelease' : 'assembleDebug';
runStep(
  `[3/3] Executando Gradle (${gradleTask})...`,
  gradleWrapper,
  [gradleTask, '--no-daemon'],
  androidDir,
  {
    ANDROID_HOME: androidSdk,
    ANDROID_SDK_ROOT: androidSdk,
  }
);

const apkSourceCandidates = isRelease
  ? [
      path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
      path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk'),
    ]
  : [path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')];

const foundApk = apkSourceCandidates.find((p) => fs.existsSync(p));
if (!foundApk) {
  fail(
    'O Gradle concluiu, mas o arquivo .apk nao foi encontrado em android/app/build/outputs/apk/.',
    'Verifique os logs do Gradle acima para mais detalhes.'
  );
}

if (isRelease && foundApk.endsWith('unsigned.apk')) {
  fail(
    'O Gradle gerou um APK nao assinado (app-release-unsigned.apk).',
    'Verifique suas credenciais em android/keystore.properties antes de distribuir.'
  );
}

fs.mkdirSync(outputDir, { recursive: true });
const finalApkName = isRelease ? 'NovelForge-Android-release.apk' : 'NovelForge-Android.apk';
const finalApkPath = path.join(outputDir, finalApkName);
fs.copyFileSync(foundApk, finalApkPath);

const sizeMb = (fs.statSync(finalApkPath).size / (1024 * 1024)).toFixed(2);
console.log('\n============================================================');
console.log('  APK DO NOVELFORGE GERADO COM SUCESSO!');
console.log(`  Arquivo: ${finalApkPath}`);
console.log(`  Tamanho: ${sizeMb} MB`);
console.log('============================================================\n');
