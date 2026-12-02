'use client';

import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { Field } from './field';

type Props = Omit<ComponentProps<typeof Field>, 'type' | 'trailing'>;

/**
 * Champ mot de passe avec bouton « afficher / masquer » : on voit ce qui est réellement saisi
 * (y compris ce que le navigateur a rempli tout seul) avant d'enregistrer.
 */
export function PasswordField(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...props}
      type={visible ? 'text' : 'password'}
      // Pas de correction automatique ni de majuscule forcée quand le mot de passe est affiché.
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          aria-controls={props.id ?? props.name}
          className="grid size-10 cursor-pointer place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-ink focus-visible:ring-3 focus-visible:ring-brand-200 focus-visible:outline-none"
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      }
    />
  );
}
