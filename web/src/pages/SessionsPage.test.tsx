import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { LibraryVisibility, SessionAttentionReason } from '@/api/generated';
import SessionEditorPage from '@/pages/SessionEditorPage';
import SessionsPage from '@/pages/SessionsPage';
import { HttpResponse, problem, rfc7807 } from '@/test/msw/handlers';
import { serveCopySession, serveCreateSession, serveDeleteSession, sessionDetail } from '@/test/msw/sessions';
import { OTHER_ENGINE, OWN_FULL_BODY, serveSessionEditorApi, serveSessionsApi, sessionItem, type SessionsApi } from '@/test/sessions';
import { renderWithProviders } from '@/test/render';
import { useToastStore } from '@/stores/toast';

const trainer = { auth: { roles: ['Trainer'] } };

function lastList(api: SessionsApi): URL {
  const url = api.requests.at(-1);
  if (!url) {
    throw new Error('no list request was sent');
  }
  return url;
}

function toastMessages(): string[] {
  return useToastStore.getState().toasts.map((toast) => toast.message);
}

describe('SessionsPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('lists a session with its content, formats, body parts, time and level, and counts each tab', async () => {
    serveSessionsApi();
    renderWithProviders(<SessionsPage />, trainer);

    const row = (await screen.findByRole('link', { name: 'Full body C' })).closest('tr') as HTMLElement;
    const session = within(row);
    expect(session.getByText('Strength, then an AMRAP finisher')).toBeInTheDocument();
    expect(session.getByText('3 blocks · 9 exercises')).toBeInTheDocument();
    expect(session.getByText('Sets & reps')).toBeInTheDocument();
    expect(session.getByText('AMRAP · 12 min')).toBeInTheDocument();
    expect(session.getByText('Quadriceps')).toBeInTheDocument();
    expect(session.getByText('50 min')).toBeInTheDocument();
    expect(session.getByText('Intermediate')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'All · 24' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'My library · 15' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Public · 9' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Used in' })).toBeInTheDocument();
    expect(session.getByText('3 plans')).toBeInTheDocument();
    const unusedRow = screen.getByRole('link', { name: 'Engine day' }).closest('tr') as HTMLElement;
    expect(within(unusedRow).getByText('—')).toBeInTheDocument();
  });

  it('marks only the sessions that need attention', async () => {
    const flagged = sessionItem({
      templateId: 'c0000000-0000-4000-8000-000000000003',
      name: 'Legs and core',
      attention: [{ reason: SessionAttentionReason.WorkoutUnlinked, workoutName: 'Conditioning', createdAt: '2026-12-07T10:00:00Z' }],
    });
    serveSessionsApi({ items: [flagged, OWN_FULL_BODY] });
    renderWithProviders(<SessionsPage />, trainer);

    const flaggedRow = (await screen.findByRole('link', { name: 'Legs and core' })).closest('tr') as HTMLElement;
    expect(within(flaggedRow).getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getAllByText('Needs attention')).toHaveLength(1);
  });

  it('labels each row with its library: My library for a Private session, Public for a Public one', async () => {
    const privateOwn = sessionItem({ templateId: 'c0000000-0000-4000-8000-000000000004', name: 'Private own', visibility: LibraryVisibility.Private });
    const publicOwn = sessionItem({ templateId: 'c0000000-0000-4000-8000-000000000005', name: 'Public own', visibility: LibraryVisibility.Public });
    serveSessionsApi({ items: [privateOwn, publicOwn] });
    renderWithProviders(<SessionsPage />, trainer);

    const privateRow = (await screen.findByRole('link', { name: 'Private own' })).closest('tr') as HTMLElement;
    const publicRow = (await screen.findByRole('link', { name: 'Public own' })).closest('tr') as HTMLElement;
    expect(within(privateRow).getByText('My library')).toBeInTheDocument();
    expect(within(privateRow).queryByText('Public')).not.toBeInTheDocument();
    expect(within(publicRow).getByText('Public')).toBeInTheDocument();
    expect(within(publicRow).queryByText('My library')).not.toBeInTheDocument();
  });

  it('sends the picked Time range as minutes and returns to page 1', async () => {
    const api = serveSessionsApi();
    const { user } = renderWithProviders(<SessionsPage />, { ...trainer, initialEntries: ['/sessions?page=2'] });

    await screen.findByRole('link', { name: 'Full body C' });
    expect(lastList(api).searchParams.get('page')).toBe('2');
    await user.click(screen.getByRole('button', { name: 'Time' }));
    await user.click(await screen.findByRole('checkbox', { name: '31–45 min' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Up to 30 min' }));

    await waitFor(() => expect(lastList(api).searchParams.getAll('duration')).toEqual(['From31To45', 'UpTo30']));
    expect(lastList(api).searchParams.get('page')).toBe('1');
  });

  it('reads a legacy single-value URL and drops unknown items one by one', async () => {
    const api = serveSessionsApi();
    renderWithProviders(<SessionsPage />, { ...trainer, initialEntries: ['/sessions?level=Beginner&body=Chest,Nope,Back'] });

    await screen.findByRole('link', { name: 'Full body C' });
    expect(lastList(api).searchParams.getAll('difficulty')).toEqual(['Beginner']);
    expect(lastList(api).searchParams.getAll('bodyPart')).toEqual(['Back', 'Chest']);
  });

  it('deletes after confirming and sends the version as a query parameter', async () => {
    const api = serveSessionsApi();
    const deletes = serveDeleteSession();
    const { user } = renderWithProviders(<SessionsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Actions for Full body C' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    const listRequestsBefore = api.requests.length;
    await user.click(within(dialog).getByRole('button', { name: 'Delete session' }));

    await waitFor(() => expect(deletes.requests).toHaveLength(1));
    expect(deletes.requests[0].pathname).toBe(`/training/session-templates/${OWN_FULL_BODY.templateId}`);
    expect(deletes.requests[0].searchParams.get('version')).toBe('3');
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(listRequestsBefore));
  });

  it('explains a version conflict and refetches the list', async () => {
    const api = serveSessionsApi();
    serveDeleteSession(() => rfc7807(409, 'SESSION_TEMPLATE_VERSION_CONFLICT'));
    const { user } = renderWithProviders(<SessionsPage />, trainer);

    await user.click(await screen.findByRole('button', { name: 'Actions for Full body C' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const listRequestsBefore = api.requests.length;
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete session' }));

    await waitFor(() =>
      expect(toastMessages()).toEqual(['This session was changed elsewhere. Please try again.']),
    );
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(listRequestsBefore));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers Open and Copy but no Delete on another trainer’s session, and copies it', async () => {
    serveSessionsApi();
    const copies = serveCopySession();
    const { user } = renderWithProviders(<SessionsPage />, trainer);

    const row = (await screen.findByRole('link', { name: 'Engine day' })).closest('tr') as HTMLElement;
    expect(within(row).getByText('by Pat Example')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Actions for Engine day' }));

    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Copy to my library' }));

    await waitFor(() => expect(copies.paths).toEqual([`/training/session-templates/${OTHER_ENGINE.templateId}/copy`]));
    await waitFor(() => expect(toastMessages()).toEqual(['"Engine day" was copied to your library.']));
  });

  it('creates an empty session and opens the editor route', async () => {
    serveSessionsApi();
    const created = sessionDetail({ templateId: 'c0000000-0000-4000-8000-0000000000aa', name: 'Full body D' });
    const api = serveCreateSession(created);
    serveSessionEditorApi(created);
    const { user, router } = renderWithProviders(
      [
        { path: '/sessions', element: <SessionsPage /> },
        { path: '/sessions/:templateId', element: <SessionEditorPage /> },
      ],
      { ...trainer, initialEntries: ['/sessions'] },
    );

    await user.click(await screen.findByRole('button', { name: 'New session' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Full body D');
    await user.click(within(drawer).getByRole('button', { name: /^Public/ }));
    await user.click(within(drawer).getByRole('tab', { name: 'Level' }));
    await user.click(within(drawer).getByRole('button', { name: 'Advanced' }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await screen.findByRole('heading', { name: 'Full body D' })).toBeInTheDocument();
    expect(api.bodies).toEqual([{ name: 'Full body D', difficulty: 'Advanced', visibility: 'Public' }]);
    expect(router.state.location.pathname).toBe('/sessions/c0000000-0000-4000-8000-0000000000aa');
  });

  it('sends nothing for an empty name submitted from Level and returns to Details', async () => {
    serveSessionsApi();
    const api = serveCreateSession(sessionDetail());
    const { user } = renderWithProviders(<SessionsPage />, { ...trainer, initialEntries: ['/sessions'] });

    await user.click(await screen.findByRole('button', { name: 'New session' }));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('tab', { name: 'Level' }));
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent('Enter a name');
    expect(within(drawer).getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
    expect(within(drawer).getByRole('textbox', { name: /^Name/ })).toBeInTheDocument();
    expect(api.bodies).toEqual([]);
  });

  it('keeps the drawer open and shows the error when the server rejects the create', async () => {
    serveSessionsApi();
    serveCreateSession(sessionDetail(), () => problem(400, 'INVALID_SESSION_TEMPLATE'));
    const { user, router } = renderWithProviders(<SessionsPage />, { ...trainer, initialEntries: ['/sessions'] });

    await user.click(await screen.findByRole('button', { name: 'New session' }));
    const drawer = await screen.findByRole('dialog');
    await user.type(within(drawer).getByRole('textbox', { name: /^Name/ }), 'Full body D');
    await user.click(within(drawer).getByRole('button', { name: 'Create & open editor' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent("Couldn't create the session.");
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(drawer).getByRole('textbox', { name: /^Name/ })).toHaveValue('Full body D');
    expect(router.state.location.pathname).toBe('/sessions');
  });

  it('shows an error with Retry and recovers on retry', async () => {
    serveSessionsApi({
      listResponder: (call) => (call === 1 ? new HttpResponse(null, { status: 500 }) : undefined),
      items: [OTHER_ENGINE],
    });
    const { user } = renderWithProviders(<SessionsPage />, trainer);

    expect(await screen.findByText("Couldn't load the sessions.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'Engine day' })).toBeInTheDocument();
  });
});
