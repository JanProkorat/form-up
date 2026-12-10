import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { QuestionnaireType, type QuestionnaireSummaryDto } from '@/api/questionnaires';
import FormsPage from '@/pages/FormsPage';
import { HttpResponse, apiUrl, http } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

const trainer = { auth: { roles: ['Trainer'] } };

function form(overrides: Partial<QuestionnaireSummaryDto>): QuestionnaireSummaryDto {
  return {
    publicId: 'f0000000-0000-4000-8000-000000000000',
    title: 'Form',
    type: QuestionnaireType.Onboarding,
    isActive: true,
    isDefault: false,
    questionCount: 3,
    usedForClientCount: 0,
    dateCreated: '2026-11-01T10:00:00Z',
    editedAt: '2026-11-01T10:00:00Z',
    ...overrides,
  };
}

const ONBOARDING = form({ publicId: 'f0000000-0000-4000-8000-000000000001', title: 'Intake form' });
const CHECK_IN = form({
  publicId: 'f0000000-0000-4000-8000-000000000002',
  title: 'Weekly check-in',
  type: QuestionnaireType.CheckIn,
});
const DELETED_CHECK_IN = form({
  publicId: 'f0000000-0000-4000-8000-000000000003',
  title: 'Old check-in',
  type: QuestionnaireType.CheckIn,
  isActive: false,
});

/** Serves the forms list and the subscription lookup; records the URL of every list request. */
function serveFormsApi(): { lists: URL[] } {
  const lists: URL[] = [];
  server.use(
    http.get(apiUrl('/users/me/subscription'), () => HttpResponse.json({ features: { canSendQuestionnaires: true } })),
    http.get(apiUrl('/trainer/questionnaires'), ({ request }) => {
      lists.push(new URL(request.url));
      return HttpResponse.json({ questionnaires: [ONBOARDING, CHECK_IN, DELETED_CHECK_IN] });
    }),
  );
  return { lists };
}

describe('FormsPage', () => {
  it('filters by type in the browser and never sends a type parameter', async () => {
    const api = serveFormsApi();
    const { user } = renderWithProviders(<FormsPage />, trainer);

    expect(await screen.findByText('Intake form')).toBeInTheDocument();
    expect(screen.getByText('Weekly check-in')).toBeInTheDocument();
    expect(screen.queryByText('Old check-in')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Type' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Check-in' }));

    await waitFor(() => expect(screen.queryByText('Intake form')).not.toBeInTheDocument());
    expect(screen.getByText('Weekly check-in')).toBeInTheDocument();

    // A second type widens the filter again.
    await user.click(await screen.findByRole('checkbox', { name: 'Form' }));
    expect(await screen.findByText('Intake form')).toBeInTheDocument();
    expect(screen.getByText('Weekly check-in')).toBeInTheDocument();

    expect(api.lists.length).toBeGreaterThan(0);
    expect(api.lists.every((url) => !url.searchParams.has('type'))).toBe(true);
  });

  it('reads a legacy single-type URL as a one-item filter and ignores an unknown type', async () => {
    serveFormsApi();
    const { unmount } = renderWithProviders(<FormsPage />, { ...trainer, initialEntries: ['/forms?type=CheckIn'] });

    expect(await screen.findByText('Weekly check-in')).toBeInTheDocument();
    expect(screen.queryByText('Intake form')).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<FormsPage />, { ...trainer, initialEntries: ['/forms?type=Nope,CheckIn'] });
    expect(await screen.findByText('Weekly check-in')).toBeInTheDocument();
    expect(screen.queryByText('Intake form')).not.toBeInTheDocument();
  });
});
