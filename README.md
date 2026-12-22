# Préavéo — Ne plus oublier aucune échéance

MVP : import de PDF, détection des dates par IA (Claude), tableau de bord, rappels e-mail, historique des renouvellements, dépenses récurrentes.

## Mise en route (≈ 20 min)

1. **Supabase** : créez un projet (région UE), puis exécutez `supabase/installation-complete.sql` dans *SQL Editor*.
   (Base existante : exécutez seulement les fichiers `migration-…` qui manquent, dans l'ordre.)
   Dans *Authentication > Providers > Email*, désactivez « Confirm email » pour tester plus vite.
2. **Variables** : `cp .env.example .env.local` et remplissez-les
   (clés Supabase dans *Project Settings > API*, clé Anthropic, clé Resend, `CRON_SECRET` = une longue chaîne aléatoire).
3. **Lancer** : `npm install && npm run dev` puis http://localhost:3000
4. **Déployer** : poussez sur GitHub, importez dans Vercel, ajoutez les mêmes variables.
   `vercel.json` programme le rappel quotidien (07:00 UTC) ; Vercel envoie `CRON_SECRET` automatiquement.
5. **E-mails** : vérifiez votre domaine dans Resend, puis mettez-le dans `MAIL_FROM`.

## Comment ça marche
- `app/api/extract` : le PDF est stocké (bucket privé, un dossier par utilisateur) puis envoyé à Claude, qui renvoie un JSON ; l'utilisateur valide dans le formulaire.
- Date limite d'action = échéance − préavis. Rappels à J-90, J-30, J-7 et J0, sans doublon (`rappels_envoyes`).
- Chaque utilisateur ne voit que ses données (RLS Supabase).

## Étapes suivantes
Équipes/organisations multi-utilisateurs, paiement Stripe, import e-mail, export CSV, rappels SMS.
