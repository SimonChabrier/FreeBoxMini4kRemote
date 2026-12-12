# Télécommande Freebox Mini 4K — version PC

Version Windows de la télécommande, construite avec **Electron + React +
TypeScript**. Elle utilise le même protocole Android TV Remote v2 que l'app
mobile et reprend la même interface : pavé des chaînes 1–25, contrôles,
croix directionnelle, médias, raccourcis YouTube / Prime Video, plusieurs
Players et chaînes favorites.

## Utilisation

```bash
cd desktop
npm install
npm run dev        # développement (rechargement à chaud)
npm run dist       # installeur + exécutable portable dans dist/
```

Au premier lancement, les réglages s'ouvrent et listent les Players trouvés
sur le réseau (mDNS) : cliquez le vôtre — ou saisissez son IP — puis entrez
le code à 6 caractères affiché sur la TV. Les lancements suivants se
reconnectent sans code. Windows peut demander d'autoriser l'app dans le
pare-feu lors de la première recherche : acceptez pour les réseaux privés.

## Ce qui change par rapport au mobile

- **Raccourcis clavier**, actifs dès que la fenêtre a le focus. La liste
  complète est dans *Réglages › Raccourcis clavier*.

  | Touche | Action |
  |---|---|
  | ↑ ↓ ← → | Navigation (← → maintenables) |
  | Entrée | OK |
  | Retour arrière | Retour |
  | H / Origine | Accueil |
  | 0–9 | Chiffres (AZERTY : sans Maj) |
  | Page ↑ / Page ↓ | Chaîne suivante / précédente |
  | + / − (ou pavé numérique) | Volume |
  | M | Muet |
  | Espace | Lecture / Pause |
  | R / F (maintenir) | Retour / avance rapide |
  | P | Power |

  Sur AZERTY, la touche − de la rangée du haut sert au chiffre 6 : pour le
  volume, utilisez le pavé numérique ou les boutons.
- **Épingle « premier plan »** dans l'en-tête, pour garder la télécommande
  au-dessus des autres fenêtres.
- **Réappairer** : si le Player a oublié l'appairage, les réglages s'ouvrent
  avec les boutons *Réessayer* / *Réappairer*. Supprimer un Player efface
  aussi son certificat.
- La position de la fenêtre, les Players, les favoris et l'option « premier
  plan » sont conservés dans `%APPDATA%\Freebox Remote\`. Les certificats y
  sont chiffrés via DPAPI (`safeStorage`), l'équivalent du Keychain mobile.

## Architecture

```
src/
  main/                 process principal (Node)
    androidtv/          protocole Android TV Remote v2
    connection.ts       équivalent de AuthService + RemoteService (mobile)
    discovery.ts        recherche des Players sur le réseau (mDNS)
    store.ts            réglages JSON + certificats chiffrés
    index.ts            fenêtre, IPC
  preload/              pont IPC sécurisé (window.freebox)
  renderer/             interface React (composants repris du mobile)
  shared/types.ts       types et codes touches communs
scripts/fake-player.ts  faux Player Android TV pour tester sans TV
```

La connexion TLS tourne dans le process principal. L'interface lui envoie les
commandes par IPC (`contextIsolation` activé, `sandbox` activé, pas de
`nodeIntegration`).

`src/main/androidtv/` est un portage de
[react-native-androidtv-remote](https://github.com/vricosti/react-native-androidtv-remote)
(MIT), lui-même dérivé de `androidtv-remote`. Il utilise le TLS natif de Node
au lieu de `react-native-tcp-socket` / `modpow`, et corrige plusieurs défauts
de la lib d'origine :

- les messages sont découpés selon leur vrai préfixe de longueur (varint) :
  plusieurs messages dans un même paquet, un message coupé en deux ou un
  message de plus de 127 octets ne bloquent plus la connexion ;
- la vérification du code d'appairage ne rejette plus à tort les codes dont
  le premier octet est ≥ 0x80. Un mauvais code ne coupe plus la session : on
  peut corriger la saisie ;
- `stop()` ne peut plus laisser une reconnexion « fantôme » tourner en arrière-plan ;
- une coupure après connexion (TV redémarrée, Wi-Fi) déclenche une
  reconnexion automatique, avec un délai croissant jusqu'à 15 s. Seul un refus
  avant connexion est traité comme un appairage révoqué.

## Tests

```bash
npm run typecheck
npm run test:protocol   # appairage, commandes, reconnexion… contre un faux Player
npm run fake-player     # faux Player sur 127.0.0.1:6466/6467 pour tester l'interface
```

Avec `npm run fake-player`, ajoutez le Player `127.0.0.1` dans l'app. Le code
d'appairage et les touches reçues s'affichent dans le terminal.
