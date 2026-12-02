import { createPublisher } from './github-publisher.mjs?v=1';
import { decodeSharedPhoto } from './shared-photo.mjs?v=1';

(() => {
  const el = id => document.getElementById(id);
  const PORTFOLIO_ORIGIN = 'https://ishangokhale.com';
  if (location.origin !== PORTFOLIO_ORIGIN) {
    el('unlock-panel').hidden = true;
    el('preview-notice').hidden = false;
    return;
  }
  const STORAGE_KEY = 'ishan-portfolio-github-token';
  const fromPhotos = new URLSearchParams(location.search).get('from') === 'photos';
  el('shared-photo-panel').hidden = !fromPhotos;
  let key = '';
  let publisher = null;
  let projects = [];
  let jpeg = null;
  let imageURL = null;
  let imageVersion = 0;
  let requestId = null;
  let busy = false;
  let pollVersion = 0;

  function status(id, message, isError = false) {
    el(id).textContent = message;
    el(id).classList.toggle('error', isError);
  }

  function storedKey() {
    try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
  }

  function rememberKey(value) {
    try {
      if (value) localStorage.setItem(STORAGE_KEY, value);
      else localStorage.removeItem(STORAGE_KEY);
    } catch { /* Publishing still works when browser storage is unavailable. */ }
  }

  async function api(options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      publisher ||= createPublisher(key);
      return options.method === 'POST'
        ? await publisher.publish(Object.fromEntries(options.body), { signal: controller.signal })
        : await publisher.listProjects({ signal: controller.signal });
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The connection timed out. Keep this page open and try again; the same upload will not be added twice.');
      throw error;
    } finally { clearTimeout(timeout); }
  }

  function refreshButton() {
    el('photo').required = !jpeg;
    el('publish-button').disabled = busy || !jpeg || !el('project-form').checkValidity();
  }

  function previewText() {
    el('title-preview').textContent = el('project-title').value.trim() || 'Project title';
    el('wood-preview').textContent = el('wood').value.trim() || 'Wood type';
    el('description-preview').textContent = el('description').value.trim() || 'Your description will appear here.';
    const value = el('position').value;
    let placement = 'Choose where this project belongs.';
    if (value === 'first') placement = 'This project will be first in the lineup.';
    else if (value === 'last') placement = 'This project will be last in the lineup.';
    else if (value.startsWith('after:')) {
      const index = projects.findIndex(project => project.id === value.slice(6));
      if (index >= 0) placement = `After “${projects[index].title}”${projects[index + 1] ? ` and before “${projects[index + 1].title}”` : ', at the end of the lineup'}.`;
    }
    el('placement-preview').textContent = placement;
    refreshButton();
  }

  async function loadProjects() {
    const data = await api();
    if (!Array.isArray(data.projects)) throw new Error('The project list could not be loaded. Please try again.');
    projects = data.projects;
    const previous = el('position').value;
    el('position').replaceChildren(new Option('Choose a position', ''));
    el('position').add(new Option('First', 'first'));
    projects.forEach((project, index) => el('position').add(new Option(`After ${index + 1}. ${project.title}`, `after:${project.id}`)));
    el('position').add(new Option('Last', 'last'));
    if (Array.from(el('position').options).some(option => option.value === previous)) el('position').value = previous;
    previewText();
  }

  el('unlock-form').addEventListener('submit', async event => {
    event.preventDefault();
    key = el('publishing-key').value.trim();
    publisher = null;
    el('unlock-button').disabled = true;
    status('unlock-status', 'Opening your portfolio…');
    try {
      await loadProjects();
      rememberKey(el('remember-key').checked ? key : '');
      el('publishing-key').value = '';
      el('unlock-panel').hidden = true;
      el('project-form').hidden = false;
      status('unlock-status', '');
      if (jpeg) {
        el('shared-photo-panel').hidden = true;
        el('project-title').focus();
      } else if (fromPhotos) el('import-photo').focus();
      else el('photo').focus();
    } catch (error) {
      status('unlock-status', error.message, true);
    } finally { el('unlock-button').disabled = false; }
  });

  el('lock-button').addEventListener('click', () => {
    if (busy) return;
    key = '';
    publisher = null;
    rememberKey('');
    el('remember-key').checked = false;
    el('project-form').hidden = true;
    el('unlock-panel').hidden = false;
    el('publishing-key').focus();
  });

  function decodeImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo could not be opened. Choose a JPEG or PNG copy from Photos or Files.')); };
      img.src = url;
    });
  }

  async function preparePhoto(file) {
    if (busy) return false;
    const version = ++imageVersion;
    jpeg = null;
    if (imageURL) URL.revokeObjectURL(imageURL);
    imageURL = null;
    el('photo-preview').hidden = true;
    el('photo-preview').removeAttribute('src');
    el('photo-placeholder').hidden = false;
    el('shared-photo-thumbnail').hidden = true;
    el('shared-photo-thumbnail').removeAttribute('src');
    refreshButton();
    if (!file) return status('photo-status', '');
    if (file.size > 60 * 1024 * 1024) return status('photo-status', 'Choose a photo under 60 MB.', true);
    status('photo-status', 'Preparing your photo…');
    try {
      const img = await decodeImage(file);
      if (version !== imageVersion) return;
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 100000000) throw new Error('This photo is too large to prepare here. Choose a smaller copy.');
      const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not prepare this photo. Try reopening the page in Safari.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      canvas.width = canvas.height = 1;
      if (version !== imageVersion) return;
      if (!blob || blob.type !== 'image/jpeg' || blob.size > 8 * 1024 * 1024) throw new Error('The photo could not be prepared for upload. Choose a smaller photo.');
      jpeg = blob;
      imageURL = URL.createObjectURL(blob);
      el('photo-preview').src = imageURL;
      el('photo-preview').hidden = false;
      el('photo-placeholder').hidden = true;
      status('photo-status', 'Photo ready. Location and camera metadata are removed.');
      return true;
    } catch (error) { if (version === imageVersion) status('photo-status', error.message, true); }
    finally { if (version === imageVersion) refreshButton(); }
    return false;
  }

  el('photo').addEventListener('change', () => preparePhoto(el('photo').files[0]));

  async function importSharedPhoto(text) {
    if (busy) return;
    try {
      const file = decodeSharedPhoto(text);
      el('photo').value = '';
      if (!await preparePhoto(file)) throw new Error('This shared photo could not be opened. Share it from Photos again, or choose it using the Photo button below.');
      el('paste-shared-photo').value = '';
      el('paste-fallback').open = false;
      if (el('project-form').hidden) {
        el('shared-photo-thumbnail').src = imageURL;
        el('shared-photo-thumbnail').hidden = false;
        status('shared-photo-status', 'Photo added. Connect your portfolio below to enter the caption and choose its position.');
      } else {
        el('shared-photo-panel').hidden = true;
        el('project-title').focus();
      }
    } catch (error) {
      status('shared-photo-status', error.message, true);
    }
  }

  el('import-photo').addEventListener('click', async () => {
    if (busy) return;
    try {
      // Safari requires a deliberate tap, followed by its Paste confirmation.
      const text = await navigator.clipboard.readText();
      await importSharedPhoto(text);
    } catch {
      el('paste-fallback').open = true;
      status('shared-photo-status', 'Touch and hold in the box below, then choose Paste to bring in the photo from your Shortcut.', true);
      el('paste-shared-photo').focus();
    }
  });

  el('paste-shared-photo').addEventListener('paste', event => {
    event.preventDefault();
    importSharedPhoto(event.clipboardData?.getData('text/plain') || '');
  });
  el('paste-shared-photo').addEventListener('input', event => {
    const text = event.target.value;
    event.target.value = '';
    if (text) importSharedPhoto(text);
  });

  ['project-title', 'wood', 'description', 'position'].forEach(id => {
    el(id).addEventListener('input', previewText);
  });

  el('project-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !jpeg || !el('project-form').reportValidity()) return;
    if (![el('project-title'), el('wood'), el('description')].every(input => input.value.trim())) {
      status('publish-status', 'Enter a title, wood type, and description before publishing.', true);
      return;
    }
    busy = true;
    requestId ||= crypto.randomUUID();
    const form = new FormData();
    form.append('image', jpeg, 'portfolio.jpg');
    form.append('title', el('project-title').value.trim());
    form.append('wood', el('wood').value.trim());
    form.append('description', el('description').value.trim());
    form.append('position', el('position').value);
    form.append('request_id', requestId);
    const controls = [...el('project-form').querySelectorAll('input, textarea, select, button')];
    controls.forEach(control => { control.disabled = true; });
    el('import-photo').disabled = true;
    el('publish-button').textContent = 'Publishing…';
    status('publish-status', 'Uploading your photo and project details…');
    try {
      const result = await api({ method: 'POST', body: form });
      if (!/^upload-[a-f0-9-]+$/i.test(result.id || '')) throw new Error('The publishing response could not be verified. Try again with this page open.');
      const projectPath = `${PORTFOLIO_ORIGIN}/#${result.id}`;
      el('view-project').href = projectPath;
      el('view-project').textContent = 'View portfolio';
      el('success-heading').textContent = 'Your project is publishing.';
      el('success-detail').textContent = 'The website is updating. This page will check when your project is live.';
      el('project-form').hidden = true;
      el('success-panel').hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' });
      checkPublished(result.id, ++pollVersion);
    } catch (error) {
      status('publish-status', error.message, true);
      if (error.status === 401) status('publish-status', 'Your GitHub token was not accepted. Tap Disconnect, enter a current token, and try again. Your photo and text stay here.', true);
      if (/^upload-[a-f0-9-]+$/i.test(error.projectId || '')) {
        const link = document.createElement('a');
        link.href = `${PORTFOLIO_ORIGIN}/#${error.projectId}`;
        link.textContent = 'Review your project';
        el('publish-status').append(' ', link);
      }
    } finally {
      busy = false;
      controls.forEach(control => { control.disabled = false; });
      el('import-photo').disabled = false;
      el('publish-button').textContent = 'Publish project';
      refreshButton();
    }
  });

  async function checkPublished(id, version) {
    for (let attempt = 0; attempt < 36 && version === pollVersion; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      if (version !== pollVersion) return;
      try {
        const response = await fetch(`${PORTFOLIO_ORIGIN}/?publishing=${encodeURIComponent(id)}&check=${attempt}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000) });
        if (response.ok) {
          const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
          if (doc.getElementById(id)) {
            el('success-heading').textContent = 'Your project is live.';
            el('success-detail').textContent = 'Your photo and project details are now in the position you chose.';
            el('view-project').textContent = 'View your project';
            return;
          }
        }
      } catch { /* A temporary polling failure does not change upload success. */ }
    }
    if (version === pollVersion) el('success-detail').textContent = 'Your upload was saved, but the website has not finished updating yet. You can check the portfolio again in a few minutes.';
  }

  function resetDraft() {
    el('project-form').reset();
    jpeg = null;
    requestId = null;
    imageVersion++;
    if (imageURL) URL.revokeObjectURL(imageURL);
    imageURL = null;
    el('photo-preview').hidden = true;
    el('photo-preview').removeAttribute('src');
    el('photo-placeholder').hidden = false;
    el('shared-photo-panel').hidden = true;
    el('shared-photo-thumbnail').hidden = true;
    el('shared-photo-thumbnail').removeAttribute('src');
    status('shared-photo-status', '');
    status('photo-status', '');
    status('publish-status', '');
    previewText();
  }

  el('add-another').addEventListener('click', async () => {
    el('add-another').disabled = true;
    pollVersion++;
    resetDraft();
    try {
      await loadProjects();
      el('success-panel').hidden = true;
      el('project-form').hidden = false;
      el('photo').focus();
    } catch (error) {
      if (error.status === 401) {
        key = '';
        publisher = null;
        rememberKey('');
        el('remember-key').checked = false;
        el('success-panel').hidden = true;
        el('unlock-panel').hidden = false;
        status('unlock-status', 'Enter a current GitHub token to add another project.', true);
        el('publishing-key').focus();
      } else el('success-detail').textContent = error.message;
    }
    finally { el('add-another').disabled = false; }
  });

  const saved = storedKey();
  if (saved) {
    el('publishing-key').value = saved;
    el('remember-key').checked = true;
    el('unlock-form').requestSubmit();
  }
})();
