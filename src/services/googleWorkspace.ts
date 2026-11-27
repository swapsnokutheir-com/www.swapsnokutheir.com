declare global {
  interface Window {
    gapi?: {
      load: (apiName: string, callback: () => void) => void;
    };
    google?: {
      picker?: {
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          setOAuthToken: (token: string) => unknown;
          setCallback: (cb: (data: GooglePickerCallbackData) => void) => unknown;
          setOrigin: (origin: string) => unknown;
          setTitle: (title: string) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
        DocsView: new (viewId: string) => {
          setIncludeFolders: (val: boolean) => unknown;
          setMimeTypes: (mime: string) => unknown;
        };
        ViewId: {
          DOCS: string;
          SPREADSHEETS: string;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
      };
    };
  }
}

export interface GooglePickerPickedDoc {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
}

interface GooglePickerCallbackData {
  action: string;
  docs?: GooglePickerPickedDoc[];
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: Array<{
    sheetId: number;
    title: string;
  }>;
}

let gapiLoaderPromise: Promise<void> | null = null;

export function ensureGooglePickerLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in a browser.'));
  }
  if (window.google?.picker) {
    return Promise.resolve();
  }
  if (gapiLoaderPromise) {
    return gapiLoaderPromise;
  }

  gapiLoaderPromise = new Promise<void>((resolve, reject) => {
    const loadPickerModule = () => {
      if (!window.gapi) {
        reject(new Error('Google API script loaded without window.gapi'));
        return;
      }
      window.gapi.load('picker', () => {
        if (window.google?.picker) {
          resolve();
        } else {
          reject(new Error('Failed to initialize Google Picker module.'));
        }
      });
    };

    if (window.gapi) {
      loadPickerModule();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-google-gapi="true"]');
    if (existing) {
      existing.addEventListener('load', loadPickerModule, { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Picker script.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.dataset.googleGapi = 'true';
    script.onload = loadPickerModule;
    script.onerror = () => {
      gapiLoaderPromise = null;
      reject(new Error('Could not load https://apis.google.com/js/api.js'));
    };
    document.head.appendChild(script);
  });

  return gapiLoaderPromise;
}

export async function openGoogleSpreadsheetPicker(
  accessToken: string
): Promise<GooglePickerPickedDoc | null> {
  await ensureGooglePickerLoaded();
  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker SDK is unavailable.');
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise((resolve) => {
    const spreadsheetsView = new pickerApi.DocsView(pickerApi.ViewId.SPREADSHEETS);
    spreadsheetsView.setIncludeFolders(true);

    const builder = new pickerApi.PickerBuilder();
    builder.addView(spreadsheetsView);
    builder.addView(pickerApi.ViewId.DOCS);
    builder.setOAuthToken(accessToken);
    builder.setOrigin(pickerOrigin);
    builder.setTitle('Select a Google Sheet or Drive File');
    builder.setCallback((data: GooglePickerCallbackData) => {
      if (data.action === pickerApi.Action.PICKED && data.docs && data.docs.length > 0) {
        resolve(data.docs[0]);
      } else if (data.action === pickerApi.Action.CANCEL) {
        resolve(null);
      }
    });

    const picker = builder.build();
    picker.setVisible(true);
  });
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(sheetId,title)`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Sheets metadata request failed (${res.status})`);
  }

  const sheets = Array.isArray(data.sheets)
    ? data.sheets.map((s: { properties?: { sheetId?: number; title?: string } }) => ({
        sheetId: Number(s.properties?.sheetId ?? 0),
        title: String(s.properties?.title || 'Sheet'),
      }))
    : [];

  return {
    spreadsheetId,
    title: String(data.properties?.title || 'Untitled Spreadsheet'),
    sheets,
  };
}

export async function fetchSheetValues(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<string[][]> {
  const escapedTab = `'${sheetTitle.replace(/'/g, "''")}'!A1:Z100`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(escapedTab)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Sheets read failed (${res.status})`);
  }
  return Array.isArray(data.values) ? (data.values as string[][]) : [];
}

export async function appendSheetValues(
  spreadsheetId: string,
  sheetTitle: string,
  rows: Array<Array<string | number>>,
  accessToken: string
): Promise<{ updatedRows: number }> {
  const escapedTab = `'${sheetTitle.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(escapedTab)}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: rows,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Sheets append failed (${res.status})`);
  }
  return {
    updatedRows: Number(data?.updates?.updatedRows ?? rows.length),
  };
}

// ==================== GOOGLE DRIVE RECENT FILES ====================
export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export async function listDriveFiles(
  accessToken: string,
  mimeFilter?: string
): Promise<DriveFileSummary[]> {
  const qParts = ['trashed = false'];
  if (mimeFilter) {
    qParts.push(`mimeType = '${mimeFilter.replace(/'/g, "\\'")}'`);
  }
  const url = `https://www.googleapis.com/drive/v3/files?pageSize=12&orderBy=modifiedTime desc&q=${encodeURIComponent(
    qParts.join(' and ')
  )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Drive file listing failed (${res.status})`);
  }
  return Array.isArray(data.files) ? (data.files as DriveFileSummary[]) : [];
}

// ==================== GOOGLE CALENDAR ====================
export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export async function listCalendarEvents(
  accessToken: string,
  maxResults = 10
): Promise<CalendarEventItem[]> {
  const timeMin = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
      timeMin
    )}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Calendar read failed (${res.status})`);
  }
  return Array.isArray(data.items) ? (data.items as CalendarEventItem[]) : [];
}

export async function createCalendarEvent(
  accessToken: string,
  payload: { summary: string; description?: string; startIso: string; endIso: string }
): Promise<CalendarEventItem> {
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: payload.summary,
        description: payload.description || '',
        start: { dateTime: payload.startIso },
        end: { dateTime: payload.endIso },
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Calendar create failed (${res.status})`);
  }
  return data as CalendarEventItem;
}

// ==================== GMAIL ====================
export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

function toBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeRfc2047Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export async function listGmailMessages(
  accessToken: string,
  maxResults = 8
): Promise<GmailMessageSummary[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const listData = await listRes.json();
  if (!listRes.ok) {
    throw new Error(listData?.error?.message || `Gmail list failed (${listRes.status})`);
  }
  const refs = Array.isArray(listData.messages)
    ? (listData.messages as Array<{ id: string }>)
    : [];
  const details = await Promise.all(
    refs.slice(0, maxResults).map(async (m) => {
      const r = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          m.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const d = await r.json();
      const headers = (d?.payload?.headers || []) as Array<{ name: string; value: string }>;
      const pick = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
      return {
        id: m.id,
        subject: pick('Subject') || '(No Subject)',
        from: pick('From') || 'Unknown sender',
        date: pick('Date') || '',
        snippet: String(d?.snippet || ''),
      };
    })
  );
  return details;
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; bodyText: string }
): Promise<{ id: string }> {
  const rawEmail = [
    `To: ${payload.to.trim()}`,
    `Subject: ${encodeRfc2047Utf8(payload.subject.trim())}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    payload.bodyText,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64UrlUtf8(rawEmail) }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gmail send failed (${res.status})`);
  }
  return { id: String(data.id || '') };
}

// ==================== GOOGLE DOCS ====================
export interface GoogleDocSummary {
  documentId: string;
  title: string;
  bodyText: string;
}

export async function createGoogleDoc(
  accessToken: string,
  payload: { title: string; initialText?: string }
): Promise<GoogleDocSummary> {
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: payload.title }),
  });
  const doc = await createRes.json();
  if (!createRes.ok) {
    throw new Error(doc?.error?.message || `Google Docs creation failed (${createRes.status})`);
  }
  const documentId = String(doc.documentId);
  if (payload.initialText && payload.initialText.trim()) {
    await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: payload.initialText,
              },
            },
          ],
        }),
      }
    );
  }
  return {
    documentId,
    title: String(doc.title || payload.title),
    bodyText: payload.initialText || '',
  };
}

export async function getGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<GoogleDocSummary> {
  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Docs read failed (${res.status})`);
  }
  const blocks = (data?.body?.content || []) as Array<{
    paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
  }>;
  const text = blocks
    .map((b) =>
      (b.paragraph?.elements || []).map((el) => el.textRun?.content || '').join('')
    )
    .join('');
  return {
    documentId: String(data.documentId || documentId),
    title: String(data.title || 'Untitled Doc'),
    bodyText: text.trim(),
  };
}

// ==================== GOOGLE SLIDES ====================
export interface GoogleSlidesSummary {
  presentationId: string;
  title: string;
  slideCount: number;
}

export async function createGooglePresentation(
  accessToken: string,
  title: string
): Promise<GoogleSlidesSummary> {
  const res = await fetch('https://slides.googleapis.com/v1/presentations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Slides create failed (${res.status})`);
  }
  return {
    presentationId: String(data.presentationId),
    title: String(data.title || title),
    slideCount: Array.isArray(data.slides) ? data.slides.length : 1,
  };
}

// ==================== GOOGLE TASKS ====================
export interface GoogleTaskList {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export async function listTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const res = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Tasks lists failed (${res.status})`);
  }
  return Array.isArray(data.items) ? (data.items as GoogleTaskList[]) : [];
}

export async function listTasks(
  accessToken: string,
  taskListId = '@default'
): Promise<GoogleTaskItem[]> {
  const res = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      taskListId
    )}/tasks?showCompleted=true&maxResults=25`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Tasks read failed (${res.status})`);
  }
  return Array.isArray(data.items) ? (data.items as GoogleTaskItem[]) : [];
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  payload: { title: string; notes?: string; dueIso?: string }
): Promise<GoogleTaskItem> {
  const res = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: payload.title,
        notes: payload.notes || undefined,
        due: payload.dueIso || undefined,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Task create failed (${res.status})`);
  }
  return data as GoogleTaskItem;
}

export async function toggleGoogleTaskCompleted(
  accessToken: string,
  taskListId: string,
  task: GoogleTaskItem
): Promise<GoogleTaskItem> {
  const nextStatus = task.status === 'completed' ? 'needsAction' : 'completed';
  const res = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      taskListId
    )}/tasks/${encodeURIComponent(task.id)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: nextStatus }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Task update failed (${res.status})`);
  }
  return data as GoogleTaskItem;
}

// ==================== GOOGLE KEEP (ENTERPRISE DELEGATION AWARE) ====================
export async function fetchKeepNotes(accessToken: string): Promise<Array<{ name: string; title?: string }>> {
  const res = await fetch('https://keep.googleapis.com/v1/notes', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error?.message ||
        'Google Keep REST API requires Google Workspace Enterprise Domain-Wide Delegation. Standard consumer Google sign-in does not permit keep scopes — save notes to Google Docs or Google Tasks instead.'
    );
  }
  return Array.isArray(data.notes) ? data.notes : [];
}

// ==================== GOOGLE FORMS ====================
export interface GoogleFormSummary {
  formId: string;
  title: string;
  responderUri?: string;
}

export async function createGoogleForm(
  accessToken: string,
  payload: { title: string; questionTitle?: string }
): Promise<GoogleFormSummary> {
  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ info: { title: payload.title } }),
  });
  const form = await createRes.json();
  if (!createRes.ok) {
    throw new Error(form?.error?.message || `Google Form create failed (${createRes.status})`);
  }
  const formId = String(form.formId);
  if (payload.questionTitle && payload.questionTitle.trim()) {
    await fetch(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              createItem: {
                item: {
                  title: payload.questionTitle.trim(),
                  questionItem: {
                    question: {
                      required: true,
                      textQuestion: { paragraph: false },
                    },
                  },
                },
                location: { index: 0 },
              },
            },
          ],
        }),
      }
    );
  }
  return {
    formId,
    title: String(form?.info?.title || payload.title),
    responderUri: form.responderUri ? String(form.responderUri) : undefined,
  };
}

export async function listFormResponses(
  accessToken: string,
  formId: string
): Promise<Array<{ responseId: string; createTime: string }>> {
  const res = await fetch(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}/responses`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Form responses failed (${res.status})`);
  }
  return Array.isArray(data.responses) ? data.responses : [];
}

// ==================== GOOGLE CONTACTS (PEOPLE API) ====================
export interface GoogleContactItem {
  resourceName: string;
  name: string;
  email?: string;
  phone?: string;
}

export async function listContacts(accessToken: string): Promise<GoogleContactItem[]> {
  const res = await fetch(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=25',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Contacts list failed (${res.status})`);
  }
  const connections = Array.isArray(data.connections) ? data.connections : [];
  return connections.map((c: Record<string, unknown>) => {
    const names = (c.names as Array<{ displayName?: string }>) || [];
    const emails = (c.emailAddresses as Array<{ value?: string }>) || [];
    const phones = (c.phoneNumbers as Array<{ value?: string }>) || [];
    return {
      resourceName: String(c.resourceName || ''),
      name: names[0]?.displayName || 'Unnamed Contact',
      email: emails[0]?.value,
      phone: phones[0]?.value,
    };
  });
}

export async function createGoogleContact(
  accessToken: string,
  payload: { givenName: string; email?: string; phone?: string }
): Promise<GoogleContactItem> {
  const res = await fetch('https://people.googleapis.com/v1/people:createContact', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      names: [{ givenName: payload.givenName }],
      emailAddresses: payload.email ? [{ value: payload.email }] : undefined,
      phoneNumbers: payload.phone ? [{ value: payload.phone }] : undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Create contact failed (${res.status})`);
  }
  return {
    resourceName: String(data.resourceName || ''),
    name: payload.givenName,
    email: payload.email,
    phone: payload.phone,
  };
}

// ==================== GOOGLE CLASSROOM ====================
export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  courseState?: string;
}

export interface ClassroomAnnouncement {
  id: string;
  text: string;
  creationTime?: string;
}

export async function listClassroomCourses(accessToken: string): Promise<ClassroomCourse[]> {
  const res = await fetch('https://classroom.googleapis.com/v1/courses?pageSize=20', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Classroom courses failed (${res.status})`);
  }
  return Array.isArray(data.courses) ? (data.courses as ClassroomCourse[]) : [];
}

export async function listCourseAnnouncements(
  accessToken: string,
  courseId: string
): Promise<ClassroomAnnouncement[]> {
  const res = await fetch(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements?pageSize=10`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Classroom announcements failed (${res.status})`);
  }
  return Array.isArray(data.announcements) ? (data.announcements as ClassroomAnnouncement[]) : [];
}

export async function postCourseAnnouncement(
  accessToken: string,
  courseId: string,
  text: string
): Promise<ClassroomAnnouncement> {
  const res = await fetch(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Classroom announcement post failed (${res.status})`);
  }
  return data as ClassroomAnnouncement;
}
