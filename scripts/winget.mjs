// Writes the winget manifests of a published release: node scripts/winget.mjs 2.4.0
// The files are for a pull request to microsoft/winget-pkgs; nothing is sent from here.
import fs from 'node:fs';
import path from 'node:path';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('usage: node scripts/winget.mjs 2.4.0');
const id = 'highlvmami.Zelvo';
const repo = 'https://github.com/highlvmami/Zelvo';
const file = `Zelvo-Setup-${version}.exe`;

const release = await (await fetch(`https://api.github.com/repos/highlvmami/Zelvo/releases/tags/v${version}`)).json();
const asset = release.assets?.find(a => a.name === file);
const sha = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1]?.toUpperCase();
if (!sha) throw new Error('no published installer with a SHA-256 for ' + version);

const head = (type, extra) => `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.1.10.0.schema.json\n\nPackageIdentifier: ${id}\nPackageVersion: ${version}\n${extra}ManifestType: ${type}\nManifestVersion: 1.10.0\n`;
const locale = (lang, type, short, description) => head(type, `PackageLocale: ${lang}
Publisher: Muhammet Oruçoğlu
PublisherUrl: https://github.com/highlvmami
PublisherSupportUrl: ${repo}/issues
PackageName: Zelvo
PackageUrl: https://highlvmami.github.io/Zelvo/
License: MIT
LicenseUrl: ${repo}/blob/main/LICENSE
ShortDescription: ${short}
Description: ${description}
${type === 'defaultLocale' ? 'Moniker: zelvo\n' : ''}Tags:
- browser
- web-browser
ReleaseNotesUrl: ${repo}/releases/tag/v${version}
`);

const dir = path.join('winget', version);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, id + '.yaml'), head('version', 'DefaultLocale: en-US\n'));
fs.writeFileSync(path.join(dir, id + '.locale.en-US.yaml'), locale('en-US', 'defaultLocale', 'Free, open source web browser for Windows', 'A Chromium-based browser with ad and tracker blocking, tab groups, split view and local data encryption. No API keys and no quotas.'));
fs.writeFileSync(path.join(dir, id + '.locale.tr-TR.yaml'), locale('tr-TR', 'locale', 'Windows için ücretsiz, açık kaynak web tarayıcısı', 'Reklam ve izleyici engelleme, sekme grupları, bölünmüş ekran ve yerel veri şifreleme içeren Chromium tabanlı tarayıcı. API anahtarı ve kota yok.'));
fs.writeFileSync(path.join(dir, id + '.installer.yaml'), head('installer', `InstallerType: nullsoft
Scope: user
InstallModes:
- interactive
- silent
UpgradeBehavior: install
ReleaseDate: ${release.published_at.slice(0, 10)}
Installers:
- Architecture: x64
  InstallerUrl: ${asset.browser_download_url}
  InstallerSha256: ${sha}
`));
console.log('written: ' + dir);
