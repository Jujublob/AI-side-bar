# InfinityAI — consignes pour agents (vibe, Claude, Codex…)

## Environnement cible
- Termux natif Android (aarch64, bionic), pas de proot, pas de compilation :
  l'utilisateur veut du 100 % précompilé (paquets Termux, wheels via Python
  glibc de glibc-runner, binaires via le loader `$PREFIX/glibc`).
- Les wheels PyPI manylinux ne marchent QUE sous le Python glibc
  (`~/.local/share/ai-termux/py-glibc`), jamais sous le Python bionic de
  Termux (libs glibc ≠ bionic — vérifié par readelf).
- `LD_PRELOAD` de Termux (libtermux-exec.so, bionic) doit être unset avant
  tout binaire glibc.

## Méthode de travail
- Ne JAMAIS masquer une erreur (`2>/dev/null`) sur une étape critique :
  faire afficher l'erreur, c'est elle qui diagnostique.
- Tester le bloc de script exact (harnais avec stubs) avant de pousser.
- **Proposer proactivement les bonnes idées** : quand une alternative
  (outil, approche, simplification) est objectivement meilleure que ce qui
  est demandé, la proposer à l'utilisateur avec ses avantages/inconvénients
  avant de coder, puis suivre sa décision.
