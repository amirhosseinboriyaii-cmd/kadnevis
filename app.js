const BUCKET = 'knkm-public';
const MAX_FILE_SIZE = 200 * 1024 * 1024;
const MAX_THUMBNAIL_SIZE = 2 * 1024 * 1024;
const modal = document.getElementById('modal');
const dialog = document.getElementById('dialog');
const storageStatus = document.getElementById('storageStatus');
let supabaseClient = null;
let items = [];
let currentUser = null;
let isAdmin = false;
let supabaseInitializationMessage = '';

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function typeLabel(type) {
  return type === 'games' ? 'بازی' : type === 'music' ? 'آهنگ' : 'ویدیوی آپارات';
}

function setStatus(message = '') {
  storageStatus.textContent = message;
  storageStatus.hidden = !message;
}

function isPublicKey(key) {
  if (typeof key !== 'string' || key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

function loadSupabaseSdk() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    script.onload = resolve;
    script.onerror = () => reject(new Error('کتابخانه Supabase بارگذاری نشد.'));
    document.head.append(script);
  });
}

async function initializeSupabase() {
  const config = window.KNKM_SUPABASE_CONFIG;
  if (!config?.url || !isPublicKey(config.publishableKey)) {
    supabaseInitializationMessage = 'پیکربندی عمومی Supabase در دسترس نیست. آدرس پروژه و کلید Publishable را در supabase-config.js بررسی کنید.';
    setStatus(supabaseInitializationMessage);
    return false;
  }
  try {
    const projectUrl = new URL(config.url);
    if (projectUrl.protocol !== 'https:') throw new Error('آدرس Supabase باید HTTPS باشد.');
    if (!window.supabase?.createClient) await loadSupabaseSdk();
    if (!window.supabase?.createClient) {
      throw new Error('کتابخانه Supabase بارگذاری شد اما اتصال آن در دسترس نیست.');
    }
    supabaseClient = window.supabase.createClient(projectUrl.origin, config.publishableKey);
    supabaseInitializationMessage = '';
    return true;
  } catch (error) {
    supabaseInitializationMessage = `راه‌اندازی اتصال Supabase ناموفق بود: ${error.message}`;
    setStatus(supabaseInitializationMessage);
    return false;
  }
}

function publicUrl(path) {
  return path ? supabaseClient.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : '';
}

function downloadUrl(path, fileName) {
  const url = new URL(publicUrl(path));
  url.searchParams.set('download', fileName || 'download');
  return url.toString();
}

function toItem(row) {
  return {
    ...row,
    desc: row.description,
    url: row.video_url,
    fileUrl: publicUrl(row.file_path),
    downloadUrl: row.file_path ? downloadUrl(row.file_path, row.file_name) : '',
    thumbnailUrl: publicUrl(row.thumbnail_path)
  };
}

async function loadPublicContent() {
  const { data, error } = await supabaseClient
    .from('knkm_content')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  items = data.map(toItem);
  renderAll();
}

function render(type) {
  const grid = document.getElementById(`${type}Grid`);
  if (!grid) return;
  const query = (document.querySelector(`[data-search="${type}"]`)?.value || '').trim().toLowerCase();
  const category = document.querySelector(`[data-filter="${type}"]`)?.value || '';
  const visibleItems = items.filter(item =>
    item.type === type &&
    (!category || item.category === category) &&
    (!query || `${item.name} ${item.desc} ${item.category}`.toLowerCase().includes(query))
  );
  grid.innerHTML = visibleItems.length ? visibleItems.map(item => {
    let media = '';
    if (type === 'videos' && item.thumbnailUrl) {
      media = `<img class="contentThumb" src="${esc(item.thumbnailUrl)}" alt="${esc(item.name)}">`;
    } else if (type === 'music' && item.fileUrl) {
      media = `<audio controls preload="none" src="${esc(item.fileUrl)}"></audio>`;
    } else {
      media = `<div class="thumb"><span class="tag">${esc(typeLabel(type))}</span>${esc(item.icon || '✦')}</div>`;
    }

    let action = '';
    if (type === 'videos') {
      action = `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">تماشا در آپارات</a>`;
    } else if (item.fileUrl) {
      action = `<a class="btn" href="${esc(item.downloadUrl)}">${type === 'games' ? 'دانلود بازی' : 'دانلود آهنگ'}</a>`;
    } else {
      action = '<span class="notice">فایلی ثبت نشده</span>';
    }

    return `<article class="card">${media}<div class="cardBody"><h3>${esc(item.name)}</h3><p>${esc(item.desc)}</p><div class="meta"><span>${esc(item.category || 'عمومی')}</span><span>${typeLabel(type)}</span></div><div class="cardActions">${action}<button class="btn secondary" onclick="details('${esc(item.id)}')">جزئیات</button></div></div></article>`;
  }).join('') : `<div class="empty">${type === 'games' ? 'هنوز بازی‌ای اضافه نشده است.' : type === 'music' ? 'هنوز آهنگی اضافه نشده است.' : 'هنوز ویدیویی اضافه نشده است.'}</div>`;
}

function renderAll() {
  ['games', 'music', 'videos'].forEach(render);
}

function openModal(html) {
  dialog.innerHTML = html;
  modal.classList.add('show');
}

function closeModal() {
  modal.classList.remove('show');
}

function details(id) {
  const item = items.find(entry => entry.id === id);
  if (!item) return;
  openModal(`<h3>${esc(item.name)}</h3><p>${esc(item.desc)}</p><div class="notice">دسته‌بندی: ${esc(item.category || 'عمومی')}</div><div class="dialogActions"><button class="close" onclick="closeModal()">بستن</button>${item.type === 'videos' ? `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">باز کردن آپارات</a>` : ''}</div>`);
}

function showLogin() {
  if (!supabaseClient) {
    const message = supabaseInitializationMessage || 'اتصال Supabase در دسترس نیست. وضعیت اتصال را بررسی و صفحه را دوباره بارگذاری کنید.';
    openModal(`<h3>اتصال انتشار در دسترس نیست</h3><p>${esc(message)}</p><div class="dialogActions"><button class="close" onclick="closeModal()">بستن</button></div>`);
    return;
  }
  openModal(`<h3>ورود مدیریت</h3><p style="color:#aaa;font-size:12px">با حساب مدیر Supabase وارد شوید.</p><form onsubmit="loginAdmin(event)"><div class="field"><label for="adminEmail">ایمیل</label><input id="adminEmail" type="email" autocomplete="username" required></div><div class="field"><label for="adminPassword">رمز عبور</label><input id="adminPassword" type="password" autocomplete="current-password" required></div><div class="dialogActions"><button type="button" class="close" onclick="closeModal()">انصراف</button><button type="submit" class="btn">ورود</button></div></form>`);
}

async function loginAdmin(event) {
  event.preventDefault();
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    alert(`ورود انجام نشد: ${error.message}`);
    return;
  }
  currentUser = data.user;
  try {
    await verifyAdmin();
    await loadPublicContent();
    adminPanel();
  } catch (adminError) {
    await supabaseClient.auth.signOut();
    currentUser = null;
    isAdmin = false;
    alert(adminError.message);
  }
}

async function verifyAdmin() {
  const { data, error } = await supabaseClient.rpc('is_knkm_admin');
  if (error) throw new Error(`بررسی دسترسی مدیر ناموفق بود: ${error.message}`);
  if (data !== true) throw new Error('این حساب در فهرست مدیران Supabase نیست.');
  isAdmin = true;
}

function getLocalItems() {
  const ids = new Set();
  return ['knkm_content_v2', 'knkm_content_v1'].flatMap(key => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(item => {
        if (!item || !['games', 'music', 'videos'].includes(item.type) || ids.has(item.id)) return false;
        ids.add(item.id);
        return true;
      });
    } catch (error) {
      console.error(`Could not read previous local content from ${key}.`, error);
      return [];
    }
  });
}

function adminPanel() {
  if (!isAdmin) return;
  const legacyItems = getLocalItems().filter(item => item.type === 'videos' ? item.thumbData : item.fileData);
  openModal(`<h3>پنل مدیریت محتوا</h3>
  <div class="field"><label for="fType">نوع محتوا</label><select id="fType" onchange="updateAdminFields()"><option value="games">بازی</option><option value="music">آهنگ</option><option value="videos">ویدیوی آپارات</option></select></div>
  <div class="field"><label for="fName">نام محتوا</label><input id="fName" placeholder="عنوان محتوا"></div>
  <div class="field"><label for="fCategory">دسته‌بندی</label><input id="fCategory" placeholder="مثلاً سرگرمی"></div>
  <div class="field"><label for="fDesc">توضیحات</label><textarea id="fDesc" placeholder="توضیح کوتاه"></textarea></div>
  <div id="fileFields"><div class="field"><label for="fFile">فایل بازی یا آهنگ</label><input id="fFile" type="file"></div></div>
  <div class="field" id="videoUrlField" style="display:none"><label for="fUrl">لینک ویدیوی آپارات</label><input id="fUrl" type="url" placeholder="https://www.aparat.com/v/..."></div>
  <div class="field" id="thumbField" style="display:none"><label for="fThumb">تصویر بندانگشتی ویدیو</label><input id="fThumb" type="file" accept="image/*"></div>
  <div class="field" id="iconField"><label for="fIcon">آیکون (اختیاری)</label><input id="fIcon" maxlength="8" value="✦"></div>
  <div class="dialogActions"><button type="button" class="close" onclick="closeModal()">بستن</button><button type="button" class="btn" onclick="addItem()">افزودن محتوا</button><button type="button" class="close" onclick="logoutAdmin()">خروج</button></div>
  ${legacyItems.length ? `<div class="notice">${legacyItems.length} محتوای ذخیره‌شده در این مرورگر پیدا شد. <button class="close" type="button" onclick="migrateLocalContent()">انتقال به انتشار عمومی</button></div>` : ''}
  <div class="adminList">${items.map(item => `<div class="adminRow"><span>${esc(item.name)} — ${typeLabel(item.type)}</span><button type="button" class="danger" onclick="deleteItem('${esc(item.id)}')">حذف</button></div>`).join('')}</div>
  <div class="notice">فایل‌های بازی و موسیقی تا ۲۰۰ مگابایت در فضای عمومی ذخیره می‌شوند. فقط حساب‌های ثبت‌شده به‌عنوان مدیر اجازه تغییر محتوا دارند.</div>`);
}

function updateAdminFields() {
  const type = document.getElementById('fType').value;
  document.getElementById('fileFields').style.display = type === 'videos' ? 'none' : 'block';
  document.getElementById('videoUrlField').style.display = type === 'videos' ? 'block' : 'none';
  document.getElementById('thumbField').style.display = type === 'videos' ? 'block' : 'none';
  document.getElementById('iconField').style.display = type === 'videos' ? 'none' : 'block';
  document.getElementById('fFile').accept = type === 'games' ? '.html,.htm,.zip,.apk,application/octet-stream,audio/*' : 'audio/*';
}

function safeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120) || 'upload';
}

async function uploadFile(folder, file) {
  const path = `${folder}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await supabaseClient.storage.from(BUCKET).upload(path, file, {
    cacheControl: '3600',
    contentType: file.type || 'application/octet-stream',
    upsert: false
  });
  if (error) throw error;
  return path;
}

async function createRemoteItem(item, file, thumbnail, legacyId = null) {
  const uploadedPaths = [];
  try {
    const filePath = file ? await uploadFile(item.type, file) : null;
    if (filePath) uploadedPaths.push(filePath);
    const thumbnailPath = thumbnail ? await uploadFile('thumbnails', thumbnail) : null;
    if (thumbnailPath) uploadedPaths.push(thumbnailPath);
    const row = {
      type: item.type,
      name: item.name,
      category: item.category || 'عمومی',
      description: item.desc,
      icon: item.icon || '✦',
      file_path: filePath,
      file_name: file?.name || null,
      video_url: item.url || null,
      thumbnail_path: thumbnailPath,
      legacy_id: legacyId
    };
    const { error } = await supabaseClient.from('knkm_content').insert(row);
    if (error) throw error;
  } catch (error) {
    if (uploadedPaths.length) {
      const { error: cleanupError } = await supabaseClient.storage.from(BUCKET).remove(uploadedPaths);
      if (cleanupError) console.error('Uploaded file cleanup failed after publishing error.', cleanupError);
    }
    throw error;
  }
}

async function addItem() {
  if (!isAdmin) return;
  const type = document.getElementById('fType').value;
  const name = document.getElementById('fName').value.trim();
  const category = document.getElementById('fCategory').value.trim() || 'عمومی';
  const desc = document.getElementById('fDesc').value.trim();
  const item = { type, name, category, desc, icon: document.getElementById('fIcon')?.value.trim() || '✦' };
  if (!name || !desc) {
    alert('نام و توضیحات را وارد کنید.');
    return;
  }

  let file = null;
  let thumbnail = null;
  if (type === 'videos') {
    item.url = document.getElementById('fUrl').value.trim();
    thumbnail = document.getElementById('fThumb').files[0];
    if (!/^https?:\/\/(www\.)?aparat\.com\//i.test(item.url)) {
      alert('لینک معتبر آپارات را وارد کنید.');
      return;
    }
    if (!thumbnail) {
      alert('تصویر بندانگشتی ویدیو را انتخاب کنید.');
      return;
    }
    if (thumbnail.size > MAX_THUMBNAIL_SIZE) {
      alert('حجم تصویر باید کمتر از ۲ مگابایت باشد.');
      return;
    }
  } else {
    file = document.getElementById('fFile').files[0];
    if (!file) {
      alert('فایل محتوا را انتخاب کنید.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      alert('حجم فایل باید کمتر از ۲۰۰ مگابایت باشد.');
      return;
    }
  }

  try {
    await createRemoteItem(item, file, thumbnail);
  } catch (error) {
    console.error('Content publishing failed.', error);
    alert(`انتشار محتوا ناموفق بود: ${error.message}`);
    return;
  }

  try {
    await loadPublicContent();
  } catch (error) {
    console.error('Published content could not be refreshed.', error);
    setStatus(`محتوا در Supabase ثبت شد، اما تازه‌سازی فهرست ناموفق بود: ${error.message}`);
    adminPanel();
    alert(`محتوا ثبت شد، اما فهرست سایت تازه‌سازی نشد: ${error.message}`);
    return;
  }
  setStatus(`«${name}» با موفقیت منتشر شد و در فهرست عمومی نمایش داده می‌شود.`);
  adminPanel();
  alert(`«${name}» با موفقیت منتشر شد.`);
}

async function migrateLocalContent() {
  if (!isAdmin || !confirm('محتوای محلی ذخیره‌شده در همین مرورگر به فضای عمومی منتقل شود؟ نسخه محلی پاک نخواهد شد.')) return;
  const candidates = getLocalItems().filter(item => item.type === 'videos' ? item.thumbData : item.fileData);
  const { data: migrated, error: lookupError } = await supabaseClient
    .from('knkm_content')
    .select('legacy_id')
    .not('legacy_id', 'is', null);
  if (lookupError) {
    alert(`بررسی محتوای قبلاً منتقل‌شده ناموفق بود: ${lookupError.message}`);
    return;
  }
  const migratedIds = new Set(migrated.map(item => item.legacy_id));
  let count = 0;
  for (const oldItem of candidates) {
    if (migratedIds.has(String(oldItem.id))) continue;
    try {
      const item = {
        type: oldItem.type,
        name: oldItem.name,
        category: oldItem.category || 'عمومی',
        desc: oldItem.desc || '',
        icon: oldItem.icon,
        url: oldItem.url
      };
      const file = oldItem.fileData
        ? new File([await (await fetch(oldItem.fileData)).blob()], oldItem.fileName || oldItem.name, { type: oldItem.fileData.match(/^data:([^;,]+)/)?.[1] || 'application/octet-stream' })
        : null;
      const thumbnail = oldItem.thumbData
        ? new File([await (await fetch(oldItem.thumbData)).blob()], oldItem.fileName || 'thumbnail', { type: oldItem.thumbData.match(/^data:([^;,]+)/)?.[1] || 'image/jpeg' })
        : null;
      await createRemoteItem(item, file, thumbnail, String(oldItem.id));
      count += 1;
    } catch (error) {
      console.error(`Could not migrate local item ${oldItem.id}.`, error);
      alert(`انتقال «${oldItem.name}» ناموفق بود: ${error.message}\nموارد موفق قبلی منتشر شده‌اند و نسخه‌های محلی پاک نشده‌اند.`);
      break;
    }
  }
  await loadPublicContent();
  alert(`${count} محتوا منتشر شد. نسخه‌های ذخیره‌شده در مرورگر پاک نشده‌اند.`);
  adminPanel();
}

async function deleteItem(id) {
  if (!isAdmin || !confirm('این محتوا از سایت عمومی حذف شود؟')) return;
  const item = items.find(entry => entry.id === id);
  if (!item) return;
  const { error } = await supabaseClient.from('knkm_content').delete().eq('id', id);
  if (error) {
    alert(`حذف محتوا ناموفق بود: ${error.message}`);
    return;
  }
  const paths = [item.file_path, item.thumbnail_path].filter(Boolean);
  if (paths.length) {
    const { error: storageError } = await supabaseClient.storage.from(BUCKET).remove(paths);
    if (storageError) {
      console.error('Content row was deleted, but its storage objects could not be removed.', storageError);
      setStatus(`محتوا حذف شد، اما پاک‌کردن فایل‌های آن از فضای ذخیره‌سازی ناموفق بود: ${storageError.message}`);
    }
  }
  await loadPublicContent();
  adminPanel();
}

async function logoutAdmin() {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    alert(`خروج ناموفق بود: ${error.message}`);
    return;
  }
  currentUser = null;
  isAdmin = false;
  closeModal();
}

document.querySelectorAll('[data-search]').forEach(element =>
  element.addEventListener('input', () => render(element.dataset.search))
);
document.querySelectorAll('[data-filter]').forEach(element =>
  element.addEventListener('change', () => render(element.dataset.filter))
);
modal.addEventListener('click', event => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeModal();
});
document.getElementById('adminTrigger').addEventListener('click', showLogin);
document.getElementById('year').textContent = new Date().getFullYear();
document.getElementById('menuBtn').addEventListener('click', () =>
  document.getElementById('nav').classList.toggle('open')
);
document.querySelectorAll('#nav a').forEach(anchor => anchor.addEventListener('click', () => {
  document.getElementById('nav').classList.remove('open');
  document.querySelectorAll('#nav a').forEach(link => link.classList.remove('active'));
  anchor.classList.add('active');
}));
const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) {
    entry.target.classList.add('visible');
    observer.unobserve(entry.target);
  }
}), { threshold: 0.08 });
document.querySelectorAll('.reveal').forEach(element => observer.observe(element));

async function initialize() {
  renderAll();
  if (!await initializeSupabase()) return;
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    currentUser = data.session?.user || null;
    if (currentUser) {
      try {
        await verifyAdmin();
      } catch {
        isAdmin = false;
      }
    }
    await loadPublicContent();
    setStatus('');
  } catch (error) {
    console.error('Public content could not be loaded.', error);
    setStatus(`بارگذاری محتوای عمومی ناموفق بود: ${error.message}`);
  }
}

initialize();
