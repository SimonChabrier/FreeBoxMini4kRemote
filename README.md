# Télécommande Freebox Mini 4K

Application React Native qui transforme un téléphone en télécommande complète
pour une ou plusieurs Freebox Player Mini 4K (Android TV / Google TV), via le
protocole natif Android TV Remote v2 — le même protocole que l'application
officielle Android TV Remote de Google, sans passer par l'ancienne API HTTP
Freebox.

## Stack technique

- **React Native CLI** (pas Expo) — nécessaire pour utiliser des sockets TCP
  natifs (TLS mutuel) avec des modules natifs patchés, incompatibles avec le
  workflow managé Expo.
- **TypeScript**
- **[react-native-androidtv-remote](https://github.com/vricosti/react-native-androidtv-remote)**
  — implémentation du protocole Android TV Remote v2 (pairing, envoi de
  touches, lancement d'apps). Patchée via `patch-package` pour corriger
  plusieurs défauts :
  - découpage des messages reçus ;
  - codes d'appairage commençant par 80–FF refusés à tort ;
  - reconnexions « fantômes » après arrêt ;
  - boucle de reconnexion sans fin ;
  - appairage révoqué jamais détecté sur Android.

  Le test `__tests__/androidtvRemote.test.js` la vérifie contre un faux
  Player.
- **react-native-tcp-socket** (patché via `patch-package`) — sockets TCP/TLS
  pour la connexion au Player.
- **react-native-modpow** (patché) — calcul cryptographique pour la
  génération de certificat.
- **react-native-zeroconf** — découverte des Players sur le réseau local
  (mDNS / DNS-SD).
- **react-native-keychain** — stockage sécurisé des certificats d'appairage
  (Keychain iOS / Keystore Android).
- **@react-native-async-storage/async-storage** — persistance légère
  (IP des Players, chaînes favorites).
- **@react-native-vector-icons/material-design-icons** — icônes vectorielles.

## Points forts

- **Écran unique, sans navigation.** Tout est accessible d'un seul coup d'œil,
  sans onglets ni changement d'écran, dans l'esprit d'une vraie télécommande.
- **Détection automatique.** Les Players allumés sur le même réseau sont
  trouvés tout seuls (mDNS, service `_androidtvremote2._tcp` annoncé par les
  Android TV) : un tap suffit pour les ajouter, sans saisir d'adresse IP. La
  saisie manuelle reste possible si le réseau bloque cette découverte.
- **Multi-Players.** Plusieurs Freebox peuvent être enregistrées (nom + IP)
  et sélectionnées en un tap depuis les Réglages. Chaque Player conserve son
  propre certificat d'appairage (clé Keychain dérivée de l'IP) : changer de
  Player ne casse jamais le pairing d'un autre.
- **Reconnexion silencieuse.** Une fois appairée, l'app se reconnecte
  automatiquement au lancement suivant, sans jamais redemander le code PIN.
- **Indicateur de connexion en temps réel.** Rond vert (connecté), orange
  clignotant (connexion/reconnexion en cours), rouge (déconnecté ou erreur).
- **Chaînes favorites.** N'importe quelle chaîne du pavé 1-25 peut être
  marquée favorite ; les favoris ressortent visuellement (opacité pleine)
  pendant que le reste s'estompe.
- **Robustesse réseau.** Toutes les commandes envoyées sont protégées contre
  les coupures transitoires de socket — une commande qui échoue ne fait
  jamais planter l'app, et la reconnexion se fait sans intervention, de plus
  en plus espacée tant que le Player reste injoignable.
- **Réappairage.** Si le Player refuse le certificat (appairage révoqué côté
  TV), les Réglages s'ouvrent avec *Réessayer* / *Réappairer*. Un mauvais
  code PIN peut être corrigé sans relancer l'appairage.
- **Raccourcis d'applications** (YouTube, Prime Video) via lancement direct,
  sans passer par le Play Store.
