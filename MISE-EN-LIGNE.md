# Mise en ligne

**Fait le 2026-12-28, étapes 1 à 6.** Reste l'étape 7 (inviter Julien) et l'étape 8 (essai avec un auteur).

Aucun mot de passe ni adresse de base ne doit être envoyé par message ou écrit dans le code.

1. **Samuel** : ouvrir le site sur l'ordinateur et créer son compte (nom, email, mot de passe actuel).
2. **Julien** : créer les comptes GitHub, Vercel (Hobby) et Neon (région Frankfurt), un dépôt public vide `author-matic`, et inviter Samuel sur GitHub et Neon.
3. **Samuel** : accepter les invitations. Dans GitHub > Settings > Emails, cocher « Keep my email addresses private ».
4. **Claude, avec l'accord de Samuel** : relier ce dossier au dépôt et envoyer le code.
5. **Julien** : dans Vercel, Add New > Project, choisir `author-matic`. Dans Environment Variables, ajouter `DATABASE_URL` pour **Production** seulement, avec l'adresse Neon « pooled connection ». Puis Deploy. Le site affiche « en cours d'installation ».
6. **Samuel** : fermer le site local. Créer le fichier `.env.transfert` contenant `TRANSFER_URL=` suivi de l'adresse Neon « direct connection », lancer `npm run transfert`, puis supprimer ce fichier.
7. **Samuel** : se connecter au site en ligne. Dans Réglages, indiquer l'adresse publique, puis inviter Julien et lui envoyer son lien.
8. **Ensemble** : tester avec un auteur avant d'envoyer les liens. Ne plus utiliser la version de l'ordinateur : ses données ne suivront plus.
