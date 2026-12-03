'use client';

import type { AdminSupportSettings } from '@afrisime/shared';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card, CardHeader } from '@/components/ui/card';
import { TextArea, TextInput } from '@/components/ui/form';
import { saveSupportAction } from './actions';
import { useRun } from './settings-ui';

type Faq = AdminSupportSettings['faq'][number];

const blankToNull = (v: string) => (v.trim() ? v.trim() : null);
const newFaqId = () => `q${Date.now().toString(36)}`;

/** Numéro central (si l'agence du client n'a pas de numéro) et questions fréquentes de l'app. */
export function SupportSettings({ settings }: { settings: AdminSupportSettings }) {
  const { pending, error, run } = useRun();
  const [name, setName] = useState(settings.contact.name);
  const [phone, setPhone] = useState(settings.contact.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(settings.contact.whatsapp ?? '');
  const [hours, setHours] = useState(settings.contact.openingHours ?? '');
  const [faq, setFaq] = useState<Faq[]>(settings.faq);
  const [saved, setSaved] = useState(false);

  const edit = (i: number, change: Partial<Faq>) => {
    setFaq((all) => all.map((f, j) => (j === i ? { ...f, ...change } : f)));
    setSaved(false);
  };
  const move = (i: number, d: 'up' | 'down') => {
    const j = d === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= faq.length) return;
    setFaq((all) => {
      const next = [...all];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
    setSaved(false);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    run(
      () =>
        saveSupportAction({
          contact: {
            name: name.trim(),
            phone: blankToNull(phone),
            whatsapp: blankToNull(whatsapp),
            openingHours: blankToNull(hours),
          },
          faq: faq.map((f) => ({ ...f, question: f.question.trim(), answer: f.answer.trim() })),
        }),
      () => setSaved(true),
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {saved ? <Alert tone="success">Enregistré. L’écran « Aide » de l’app est à jour.</Alert> : null}

      <Card>
        <CardHeader
          title="Contact du support"
          description="Le client voit d’abord le numéro de son agence (onglet Agences). Ce numéro central sert si son agence n’en a pas."
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <TextInput
            name="name"
            label="Nom affiché"
            value={name}
            maxLength={60}
            required
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          <TextInput
            name="openingHours"
            label="Horaires"
            placeholder="Lun–Sam 7h30–19h"
            value={hours}
            maxLength={120}
            onChange={(e) => {
              setHours(e.target.value);
              setSaved(false);
            }}
          />
          <TextInput
            name="phone"
            label="Téléphone (appel)"
            placeholder="+228 22 00 00 00"
            value={phone}
            maxLength={30}
            onChange={(e) => {
              setPhone(e.target.value);
              setSaved(false);
            }}
          />
          <TextInput
            name="whatsapp"
            label="WhatsApp"
            hint="Vide : le numéro d’appel est utilisé."
            placeholder="+228 90 00 00 00"
            value={whatsapp}
            maxLength={30}
            onChange={(e) => {
              setWhatsapp(e.target.value);
              setSaved(false);
            }}
          />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Questions fréquentes"
          description="Affichées dans l’écran « Aide et contact » de l’app, dans cet ordre."
        />
        <ul className="divide-y divide-line">
          {faq.map((f, i) => (
            <li key={f.id} className="flex gap-3 p-5">
              <div className="flex flex-1 flex-col gap-3">
                <TextInput
                  name={`faq-${f.id}-q`}
                  label={`Question ${i + 1}`}
                  value={f.question}
                  maxLength={200}
                  required
                  onChange={(e) => edit(i, { question: e.target.value })}
                />
                <TextArea
                  name={`faq-${f.id}-a`}
                  label="Réponse"
                  value={f.answer}
                  maxLength={2000}
                  required
                  onChange={(e) => edit(i, { answer: e.target.value })}
                />
              </div>
              <div className="flex flex-col items-center gap-1 pt-7">
                {/* type="button" : ces boutons sont dans le formulaire, ils ne doivent pas l'envoyer. */}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Monter la question ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => move(i, 'up')}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Descendre la question ${i + 1}`}
                  disabled={i === faq.length - 1}
                  onClick={() => move(i, 'down')}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Supprimer la question ${i + 1}`}
                  onClick={() => {
                    setFaq((all) => all.filter((_, j) => j !== i));
                    setSaved(false);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t border-line p-4">
          <Button
            type="button"
            variant="secondary"
            disabled={faq.length >= 30}
            onClick={() => {
              setFaq((all) => [...all, { id: newFaqId(), question: '', answer: '' }]);
              setSaved(false);
            }}
          >
            <Plus className="size-4" aria-hidden /> Ajouter une question
          </Button>
        </div>
      </Card>

      <div>
        <Button type="submit" loading={pending}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
