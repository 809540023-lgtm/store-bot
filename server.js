import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, 'data.json');
const PORT = process.env.PORT || 3000;

const DEFAULT_DATA = {
  defrostItems: ['全雞', '半雞', '雞腿', '豬排', '白飯', '糯米', '炒米粉'],
  openingTasks: ['點鈔機開機', '熱水器開機', '製冰機開機', '煮茶'],
  closingTasks: [
    '收店存入冷藏成品',
    '收店存入冷凍的產品',
    '前面吧台清潔',
    '中間吧台清潔',
    '前方地板清潔',
    '後方地板清潔',
    '廁所地板清潔',
    '工作台清潔',
    '大理石台水台清潔',
  ],
  days: {},
};

function todayTaipei() {
  const now = new Date();
  const tw = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const y = tw.getFullYear();
  const m = String(tw.getMonth() + 1).padStart(2, '0');
  const d = String(tw.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function loadData() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    return { ...DEFAULT_DATA, ...JSON.parse(raw) };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function ensureDay(data, date) {
  if (!data.days[date]) {
    data.days[date] = { defrost: {}, tasks: {} };
  }
  return data.days[date];
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/owner.html'));

app.get('/api/today', async (req, res) => {
  const date = req.query.date || todayTaipei();
  const data = await loadData();
  const day = ensureDay(data, date);
  res.json({
    date,
    defrostItems: data.defrostItems,
    openingTasks: data.openingTasks,
    closingTasks: data.closingTasks,
    defrost: day.defrost,
    tasks: day.tasks,
  });
});

app.post('/api/defrost', async (req, res) => {
  const { date = todayTaipei(), quantities = {} } = req.body;
  const data = await loadData();
  const day = ensureDay(data, date);
  day.defrost = {};
  for (const item of data.defrostItems) {
    const q = Number(quantities[item]);
    if (Number.isFinite(q) && q > 0) day.defrost[item] = q;
  }
  await saveData(data);
  res.json({ ok: true, defrost: day.defrost });
});

app.post('/api/claim', async (req, res) => {
  const { date = todayTaipei(), task, employee } = req.body;
  if (!task || !['A', 'B'].includes(employee)) {
    return res.status(400).json({ error: 'task and employee (A|B) required' });
  }
  const data = await loadData();
  const day = ensureDay(data, date);
  const allTasks = [...data.openingTasks, ...data.closingTasks];
  if (!allTasks.includes(task)) return res.status(400).json({ error: 'unknown task' });
  const existing = day.tasks[task] || {};
  day.tasks[task] = {
    ...existing,
    claimedBy: employee,
    claimedAt: existing.claimedAt || new Date().toISOString(),
  };
  await saveData(data);
  res.json({ ok: true, task: day.tasks[task] });
});

app.post('/api/unclaim', async (req, res) => {
  const { date = todayTaipei(), task } = req.body;
  const data = await loadData();
  const day = ensureDay(data, date);
  delete day.tasks[task];
  await saveData(data);
  res.json({ ok: true });
});

app.post('/api/complete', async (req, res) => {
  const { date = todayTaipei(), task, employee } = req.body;
  const data = await loadData();
  const day = ensureDay(data, date);
  const existing = day.tasks[task] || {};
  day.tasks[task] = {
    ...existing,
    claimedBy: existing.claimedBy || employee,
    claimedAt: existing.claimedAt || new Date().toISOString(),
    completedAt: new Date().toISOString(),
  };
  await saveData(data);
  res.json({ ok: true, task: day.tasks[task] });
});

app.post('/api/uncomplete', async (req, res) => {
  const { date = todayTaipei(), task } = req.body;
  const data = await loadData();
  const day = ensureDay(data, date);
  if (day.tasks[task]) {
    delete day.tasks[task].completedAt;
  }
  await saveData(data);
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`store-bot running on http://localhost:${PORT}`);
});
