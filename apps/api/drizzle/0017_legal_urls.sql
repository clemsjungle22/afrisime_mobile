-- CGU et politique de confidentialité : pages du back-office sur le domaine définitif.
UPDATE "app_settings"
SET "value" = "value" || '{"termsUrl": "https://backoffice.afrisimegroup.com/cgu", "privacyUrl": "https://backoffice.afrisimegroup.com/confidentialite"}'::jsonb,
    "updated_at" = now()
WHERE "key" = 'legal.terms';
