import { useEffect, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import SessionInfoPanel from '@/components/training/sessions/editor/SessionInfoPanel';
import { draftFromDetail, type SessionDraft } from '@/components/training/sessions/editor/sessionEditorModel';
import { sessionDetail } from '@/test/msw/sessions';
import { renderWithProviders } from '@/test/render';

let latest: SessionDraft;

function Harness({ readOnly = false }: { readOnly?: boolean }) {
  const [draft, setDraft] = useState(draftFromDetail(sessionDetail({ notes: 'Warm up first' })));
  useEffect(() => {
    latest = draft;
  }, [draft]);
  return <SessionInfoPanel draft={draft} copies={[]} autoMinutes={30} readOnly={readOnly} invalid={new Set()} edit={(update) => setDraft(update)} />;
}

describe('SessionInfoPanel session note', () => {
  it('edits the note of the draft', async () => {
    const { user } = renderWithProviders(<Harness />);
    const note = screen.getByRole('textbox', { name: 'Session note' });
    expect(note).toHaveValue('Warm up first');
    expect(note).toHaveAttribute('maxlength', '1000');
    await user.type(note, ' then mobility');
    expect(latest.notes).toBe('Warm up first then mobility');
  });

  it('is disabled when the session is read-only', () => {
    renderWithProviders(<Harness readOnly />);
    expect(screen.getByRole('textbox', { name: 'Session note' })).toBeDisabled();
  });
});
