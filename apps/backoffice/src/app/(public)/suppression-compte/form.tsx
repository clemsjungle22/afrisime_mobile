'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { TextArea } from '@/components/ui/form';
import { type DeletionFormState, requestDeletionAction } from './actions';

const initial: DeletionFormState = {};

export function DeletionRequestForm() {
  const [state, action, pending] = useActionState(requestDeletionAction, initial);
  if (state.sent)
    return (
      <Alert tone="success">
        Demande reçue. Si un compte AfriSime est associé à ce numéro, notre équipe vous appellera
        pour confirmer votre identité avant de le supprimer.
      </Alert>
    );
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      <Field
        label="Numéro de téléphone du compte"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="90 12 34 56"
        required
        defaultValue={state.values?.phone}
        error={state.fields?.phone}
      />
      <TextArea
        name="message"
        label="Message (facultatif)"
        hint="Par exemple, la raison de votre demande ou le meilleur moment pour vous appeler."
        maxLength={500}
        defaultValue={state.values?.message}
        error={state.fields?.message}
      />
      <div>
        <Button type="submit" variant="danger" loading={pending}>
          Demander la suppression
        </Button>
      </div>
    </form>
  );
}
