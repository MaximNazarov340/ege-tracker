import { useEffect, useState } from 'react';
import { cloudEnabled, login, logout, register, supabase, uploadSolutions, fetchSolutions, upsertExams, fetchExams, upsertManualCounts, fetchManualCounts } from './cloud';
import { BarChart3, BookOpen, CalendarDays, ChevronRight, FileDown, FolderOpen, Gauge, LayoutDashboard, Moon, Plus, Search, Settings2, Sparkles, Sun, Target, Trash2, Trophy, Upload } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Result = { id: string; date: string; score: number; comment: string };
const initialCounts = Array.from({ length: 27 }, () => 0);
const labels = initialCounts.map((_, i) => String(i + 1).padStart(2, '0'));

export function App() {
  const [active, setActive] = useState('overview');
  const [dark, setDark] = useState(false);
  const [folder, setFolder] = useState('Папка не выбрана');
  const [scanInfo, setScanInfo] = useState({ files: 0, uniqueFiles: 0, duplicates: 0 });
  const [counts, setCounts] = useState(initialCounts);
  const [manualCounts, setManualCounts] = useState<number[]>(Array(27).fill(0));
  const [showAddSolutions, setShowAddSolutions] = useState(false);
  const [selectedTasks, setSelectedTasks] = useState<number[]>([1]);
  const [manualAmounts, setManualAmounts] = useState<Record<number, string>>({ 1: '1' });
  const [results, setResults] = useState<Result[]>([]);
  const [accountEmail, setAccountEmail] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [lastScanSolutions, setLastScanSolutions] = useState<Array<{task:number;hash:string;name:string;path:string}>>([]);
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newScore, setNewScore] = useState('');
  const [newComment, setNewComment] = useState('');
  const totalCounts = counts.map((value, index) => value + manualCounts[index]);
  const solved = totalCounts.reduce((a, b) => a + b, 0);
  const covered = totalCounts.filter(Boolean).length;
  const chartData = labels.map((task, i) => ({ task, solved: totalCounts[i] }));

  const chooseFolder = async () => {
    const selected = await window.electronAPI?.chooseFolder();
    if (!selected) return;
    setFolder(selected);
    const scanned = await window.electronAPI?.scanFolder(selected);
    if (scanned) {
      setCounts(scanned.counts);
      setScanInfo({ files: scanned.files, uniqueFiles: scanned.uniqueFiles, duplicates: scanned.duplicates });
      setLastScanSolutions(scanned.solutions);
      if (deviceId && accountEmail) {
        try {
          await uploadSolutions(scanned.solutions.map(solution => ({ task: solution.task, hash: solution.hash, name: solution.name, device: deviceId })));
          const cloud = await fetchSolutions();
          const merged = Array(27).fill(0) as number[];
          const unique = new Set<string>();
          for (const solution of cloud) { const key = `${solution.task}:${solution.hash}`; if (!unique.has(key) && solution.task >= 1 && solution.task <= 27) { unique.add(key); merged[solution.task - 1] += 1; } }
          setCounts(merged); setScanInfo(info => ({ ...info, uniqueFiles: unique.size }));
        } catch (error) { setAuthMessage(error instanceof Error ? `Синхронизация не выполнена: ${error.message}` : 'Ошибка синхронизации'); }
      }
    }
  };
  const addResult = async () => {
    const score = Number(newScore);
    if (!newDate || newScore.trim() === '' || !Number.isFinite(score) || score < 0 || score > 100) return;
    const next = [...results, { id: crypto.randomUUID(), date: newDate, score, comment: newComment.trim() }].sort((a, b) => a.date.localeCompare(b.date));
    setResults(next); setNewScore(''); setNewComment(''); await window.electronAPI?.saveResults(next);
    if (accountEmail) { try { await upsertExams(next); } catch (error) { setAuthMessage(error instanceof Error ? `Не удалось синхронизировать пробники: ${error.message}` : 'Ошибка синхронизации'); } }
  };
  const removeResult = async (id: string) => { const next = results.filter(r => r.id !== id); setResults(next); await window.electronAPI?.saveResults(next); if (accountEmail) { try { await upsertExams(next); } catch (error) { setAuthMessage(error instanceof Error ? error.message : 'Ошибка синхронизации'); } } };
  const nav = [{ id: 'overview', label: 'Обзор', icon: LayoutDashboard }, { id: 'solutions', label: 'Решения', icon: BookOpen }, { id: 'mock', label: 'Пробники', icon: Trophy }, { id: 'reports', label: 'Отчёты', icon: FileDown }, { id: 'account', label: 'Аккаунт', icon: Settings2 }];
  const examData = results.map(r => ({ date: r.date.slice(5).replace('-', '.'), score: r.score }));
  useEffect(() => {
    let mounted = true;
    Promise.all([window.electronAPI?.loadResults(), window.electronAPI?.loadManual(), window.electronAPI?.deviceId()]).then(async ([savedResults,savedManual,id]) => {
      if (!mounted) return;
      if (Array.isArray(savedResults)) setResults(savedResults as Result[]);
      if (Array.isArray(savedManual) && savedManual.length === 27) setManualCounts(savedManual);
      if (typeof id === 'string') setDeviceId(id);
      if (supabase) { const { data } = await supabase.auth.getUser(); const email = data.user?.email ?? ''; if (mounted && email) { setAccountEmail(email); } }
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (!accountEmail || !deviceId || !supabase) return;
    void syncAccount(accountEmail);
  }, [accountEmail, deviceId]);
  const syncAccount = async (email: string) => {
    if (!email) return;
    try {
      const [cloudExams, cloudManual] = await Promise.all([fetchExams(), fetchManualCounts()]);
      const localById = new Map(results.map(item => [item.id, item]));
      for (const item of cloudExams) localById.set(item.id, item);
      const mergedExams = [...localById.values()].sort((a,b)=>a.date.localeCompare(b.date));
      setResults(mergedExams); await window.electronAPI?.saveResults(mergedExams);
      if (cloudManual) { const mergedManual = manualCounts.map((value,i)=>Math.max(value, cloudManual[i] ?? 0)); setManualCounts(mergedManual); await window.electronAPI?.saveManual(mergedManual); }
      if (lastScanSolutions.length && deviceId) await uploadSolutions(lastScanSolutions.map(s=>({task:s.task,hash:s.hash,name:s.name,device:deviceId})));
      const allSolutions = await fetchSolutions();
      if (allSolutions.length) { const next = Array(27).fill(0) as number[]; const seen = new Set<string>(); for (const s of allSolutions) { const key=`${s.task}:${s.hash}`; if(!seen.has(key)&&s.task>=1&&s.task<=27){seen.add(key);next[s.task-1]++;} } setCounts(next); setScanInfo(old=>({...old,uniqueFiles:seen.size})); }
      await upsertManualCounts(manualCounts);
      await upsertExams(mergedExams);
      setAuthMessage('Данные синхронизированы между устройствами.');
    } catch (error) { setAuthMessage(error instanceof Error ? `Вход выполнен, синхронизация: ${error.message}` : 'Вход выполнен, синхронизация не завершена.'); }
  };
  const submitAuth = async (mode: 'login' | 'register') => {
    setAuthBusy(true); setAuthMessage('');
    try {
      const response = mode === 'login' ? await login(authEmail, authPassword) : await register(authEmail, authPassword);
      if (response.error) throw response.error;
      const email = response.data.user?.email ?? authEmail; setAccountEmail(email); setAuthPassword('');
      if (mode === 'register' && !response.data.session) setAuthMessage('Аккаунт создан. Подтверди email по ссылке из письма, затем войди.');
      else await syncAccount(email);
    } catch (error) { setAuthMessage(error instanceof Error ? error.message : 'Не удалось выполнить вход.'); }
    finally { setAuthBusy(false); }
  };
  const average = results.length ? Math.round(results.reduce((a, r) => a + r.score, 0) / results.length) : 0;
  const toggleManualTask = (task: number) => {
    setSelectedTasks(current => current.includes(task) ? current.filter(value => value !== task) : [...current, task].sort((a,b)=>a-b));
    setManualAmounts(current => ({ ...current, [task]: current[task] ?? '1' }));
  };
  const addManualSolutions = async () => {
    if (selectedTasks.length === 0) return;
    const next = [...manualCounts];
    for (const task of selectedTasks) {
      const amount = Number(manualAmounts[task]);
      if (!Number.isInteger(amount) || amount < 1 || amount > 999) return;
      next[task - 1] += amount;
    }
    setManualCounts(next); await window.electronAPI?.saveManual(next); setShowAddSolutions(false);
    if (accountEmail) { try { await upsertManualCounts(next); } catch (error) { setAuthMessage(error instanceof Error ? error.message : 'Ошибка синхронизации'); } }
  };

  return <div className={dark ? 'app dark' : 'app'}>
    <header className="topbar"><div className="brand"><div className="brand-mark"><Sparkles size={17}/></div><div><b>ЕГЭ · Трекер</b><span>подготовка без хаоса</span></div></div><nav className="top-nav">{nav.map(item => <button key={item.id} className={active === item.id ? 'top-nav-item active' : 'top-nav-item'} onClick={() => setActive(item.id)}>{item.label}</button>)}</nav><div className="top-actions"><button className="icon-btn" onClick={() => setDark(!dark)}>{dark ? <Sun size={17}/> : <Moon size={17}/>}</button><button className="folder-button" onClick={chooseFolder}><FolderOpen size={16}/><span>{folder === 'Папка не выбрана' ? 'Выбрать папку' : 'Сканировать'}</span></button><button className="account-chip" onClick={() => setActive('account')} title={accountEmail || 'Аккаунт'}>{accountEmail ? accountEmail.slice(0, 1).toUpperCase() : 'Л'}</button></div></header>
    <main className="main">
      <div className="crumb">ПОДГОТОВКА К ЕГЭ <ChevronRight size={12}/> {nav.find(n => n.id === active)?.label}</div>
      {active === 'overview' && <>
        <section className="hero"><div><span className="eyebrow">Панель прогресса</span><h2>Каждое решение<br/><em>приближает к цели.</em></h2><p>Собирай решения, отслеживай слабые места<br/>и наблюдай, как растёт результат.</p></div><div className="hero-orbit"><div className="orbit-ring"></div><div className="orbit-core"><span>{covered}</span><small>из 27 тем</small></div><div className="orbit-dot dot-a"></div><div className="orbit-dot dot-b"></div></div></section>
        <div className="metric-grid"><Metric icon={<BookOpen/>} label="Уникальных решений" value={String(scanInfo.uniqueFiles)} note={scanInfo.duplicates ? `${scanInfo.duplicates} дублей объединено` : 'после сканирования папки'} tone="blue"/><Metric icon={<Target/>} label="Покрытие тем" value={`${covered}/27`} note={`${Math.round(covered / 27 * 100)}% программы`} tone="violet"/><Metric icon={<Trophy/>} label="Средний пробник" value={average ? `${average}` : '—'} note={results.length ? `${results.length} пробников` : 'добавь первый результат'} tone="orange"/></div>
        <section className="content-grid"><div className="panel chart-panel"><div className="panel-head"><div><span className="panel-kicker">Распределение практики</span><h3>Решения по заданиям</h3></div><button className="ghost-button" onClick={() => setActive('solutions')}>Все задания <ChevronRight size={15}/></button></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} barCategoryGap="22%"><CartesianGrid vertical={false} stroke="var(--grid)"/><XAxis dataKey="task" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }}/><YAxis hide/><Tooltip cursor={{ fill: 'rgba(77, 116, 255, .06)' }} contentStyle={{ border: '0', borderRadius: 12, boxShadow: '0 8px 30px rgba(20,30,60,.12)' }}/><Bar dataKey="solved" radius={[5,5,2,2]}>{chartData.map((_, i) => <Cell key={i} fill={counts[i] ? (i > 20 ? '#8f7cf4' : '#4267ed') : 'var(--bar-empty)'}/>)}</Bar></BarChart></ResponsiveContainer></div></div><div className="panel focus-panel"><div className="panel-head"><div><span className="panel-kicker">Текущий фокус</span><h3>Следующий шаг</h3></div><div className="focus-icon"><Gauge size={18}/></div></div><div className="focus-body"><div className="focus-number">{covered < 27 ? String(counts.findIndex(c => c === 0) + 1).padStart(2, '0') : '✓'}</div><div><b>{covered < 27 ? `Задание ${counts.findIndex(c => c === 0) + 1}` : 'Все темы покрыты'}</b><p>{covered < 27 ? 'ещё не встречалось в практике' : 'можно переходить к повторению'}</p></div></div><button className="focus-button" onClick={() => setActive('solutions')}>Открыть решения <ChevronRight size={16}/></button></div></section>
        <section className="lower-grid"><div className="panel progress-panel"><div className="panel-head"><div><span className="panel-kicker">Ритм подготовки</span><h3>Пробники</h3></div><button className="add-link" onClick={() => setActive('mock')}><Plus size={16}/>Добавить</button></div>{results.length ? <div className="mini-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={examData}><CartesianGrid vertical={false} stroke="var(--grid)"/><XAxis dataKey="date" hide/><YAxis domain={[0,100]} hide/><Tooltip/><Line type="monotone" dataKey="score" stroke="#e98a51" strokeWidth={3} dot={{ r: 4, fill: '#fff', stroke: '#e98a51', strokeWidth: 2 }}/></LineChart></ResponsiveContainer></div> : <div className="empty-state"><CalendarDays size={20}/><span>Добавь первый пробник,<br/>чтобы увидеть динамику</span></div>}</div><div className="panel folder-panel"><div className="folder-visual"><Upload size={23}/></div><div><span className="panel-kicker">Источник данных</span><h3>{folder === 'Папка не выбрана' ? 'Подключи папку решений' : 'Папка подключена'}</h3><p>{folder === 'Папка не выбрана' ? 'Мы найдём файлы 01.py — 27.py автоматически.' : `${scanInfo.uniqueFiles} уникальных вариантов · ${scanInfo.duplicates} дублей`}</p></div><button className="round-arrow" onClick={chooseFolder}><ChevronRight size={18}/></button></div></section>
      </>}
      {active === 'solutions' && <Solutions counts={totalCounts} onScan={chooseFolder} onAdd={() => setShowAddSolutions(true)} />}
      {active === 'mock' && <Mock results={results} newDate={newDate} setNewDate={setNewDate} newScore={newScore} setNewScore={setNewScore} newComment={newComment} setNewComment={setNewComment} addResult={addResult} removeResult={removeResult} examData={examData}/>} 
      {active === 'reports' && <Reports solved={solved} covered={covered} counts={totalCounts} results={results}/>}
      {showAddSolutions && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAddSolutions(false)}}><div className="add-modal add-modal-wide"><button className="modal-close" onClick={()=>setShowAddSolutions(false)}>×</button><span className="panel-kicker">Ручной учёт</span><h2>Добавить решения</h2><p>Отметь несколько заданий и укажи количество вариантов для каждого.</p><div className="task-picker">{Array.from({length:27},(_,i)=>{const task=i+1;const checked=selectedTasks.includes(task);return <div className={checked?'task-choice selected':'task-choice'} key={task}><button type="button" onClick={()=>toggleManualTask(task)}><span>{String(task).padStart(2,'0')}</span>{checked?'✓':'+'}</button>{checked&&<input aria-label={`Количество решений задания ${task}`} type="number" min="1" max="999" value={manualAmounts[task] ?? '1'} onChange={e=>setManualAmounts(current=>({...current,[task]:e.target.value}))}/>}</div>})}</div><button className="primary-button full" onClick={addManualSolutions}><Plus size={16}/>Добавить выбранные в прогресс</button></div></div>}
      {active === 'account' && <Account email={accountEmail} authEmail={authEmail} setAuthEmail={setAuthEmail} authPassword={authPassword} setAuthPassword={setAuthPassword} message={authMessage} busy={authBusy} onLogin={() => submitAuth('login')} onRegister={() => submitAuth('register')} onLogout={async()=>{await logout();setAccountEmail('');setAuthMessage('Вы вышли из аккаунта.')}} enabled={cloudEnabled} deviceId={deviceId} lastScanSolutions={lastScanSolutions}/>} 
    </main>
  </div>
}
function Metric({icon,label,value,note,tone}:{icon:React.ReactNode;label:string;value:string;note:string;tone:string}) { return <div className="metric"><div className={`metric-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></div> }
function Solutions({counts,onScan,onAdd}:{counts:number[];onScan:()=>void;onAdd:()=>void}) { return <div className="page"><div className="page-intro"><div><span className="eyebrow">Файлы решений</span><h2>Все задания в одном месте</h2><p>Сканируй .py файлы или добавляй количество вручную.</p></div><div className="solution-actions"><button className="soft-button" onClick={onAdd}><Plus size={16}/>Добавить решения</button><button className="primary-button" onClick={onScan}><Search size={17}/>Сканировать папку</button></div></div><div className="solution-grid">{counts.map((count,i)=><div className={`solution-card ${count ? '' : 'empty'}`} key={i}><span>{String(i+1).padStart(2,'0')}</span><strong>{count}</strong><small>{count === 1 ? 'решение' : count > 1 && count < 5 ? 'решения' : 'решений'}</small><div className="solution-line"><i style={{width:`${Math.min(100,count*18+8)}%`}}/></div></div>)}</div></div> }
function Mock({results,newDate,setNewDate,newScore,setNewScore,newComment,setNewComment,addResult,removeResult,examData}:{results:Result[];newDate:string;setNewDate:(v:string)=>void;newScore:string;setNewScore:(v:string)=>void;newComment:string;setNewComment:(v:string)=>void;addResult:()=>void;removeResult:(id:string)=>void;examData:{date:string;score:number}[]}) { return <div className="page"><div className="page-intro"><div><span className="eyebrow">Результаты пробников</span><h2>Смотри, как растёт балл</h2><p>Добавляй результаты после каждой тренировки.</p></div></div><div className="mock-layout"><div className="panel form-panel"><h3>Новый пробник</h3><label>Дата<input type="date" value={newDate} onChange={e=>setNewDate(e.target.value)}/></label><label>Балл <span>0–100</span><input type="number" min="0" max="100" placeholder="Например, 72" value={newScore} onChange={e=>setNewScore(e.target.value)}/></label><label>Комментарий <span>необязательно</span><textarea rows={3} placeholder="Что получилось хорошо?" value={newComment} onChange={e=>setNewComment(e.target.value)}/></label><button className="primary-button full" onClick={addResult}><Plus size={17}/>Сохранить результат</button></div><div className="panel trend-panel"><div className="panel-head"><div><span className="panel-kicker">Динамика</span><h3>Баллы по датам</h3></div></div>{results.length ? <div className="trend-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={examData}><CartesianGrid vertical={false} stroke="var(--grid)"/><XAxis dataKey="date" axisLine={false} tickLine={false}/><YAxis domain={[0,100]} axisLine={false} tickLine={false}/><Tooltip/><Line type="monotone" dataKey="score" stroke="#e98a51" strokeWidth={3} dot={{ r: 5, fill: '#fff', stroke: '#e98a51', strokeWidth: 2 }}/></LineChart></ResponsiveContainer></div> : <div className="empty-state large"><Trophy size={22}/><span>Пока нет результатов.<br/>Добавь первый пробник слева.</span></div>}</div></div><div className="panel table-panel"><div className="panel-head"><h3>История пробников</h3><span className="count-pill">{results.length}</span></div>{results.length ? <div className="result-list">{results.map(r=><div className="result-row" key={r.id}><div className="result-date">{new Date(`${r.date}T12:00:00`).toLocaleDateString('ru-RU',{day:'2-digit',month:'short',year:'numeric'})}</div><strong>{r.score}<small>/100</small></strong><span>{r.comment || 'Без комментария'}</span><button className="delete-btn" onClick={()=>removeResult(r.id)}><Trash2 size={16}/></button></div>)}</div> : <div className="table-empty">История появится после добавления первого результата.</div>}</div></div> }
function Account({email,authEmail,setAuthEmail,authPassword,setAuthPassword,message,busy,onLogin,onRegister,onLogout,enabled,deviceId,lastScanSolutions}:{email:string;authEmail:string;setAuthEmail:(v:string)=>void;authPassword:string;setAuthPassword:(v:string)=>void;message:string;busy:boolean;onLogin:()=>void;onRegister:()=>void;onLogout:()=>void;enabled:boolean;deviceId:string;lastScanSolutions:Array<unknown>}) { return <div className="page"><div className="page-intro"><div><span className="eyebrow">Профиль и синхронизация</span><h2>{email ? 'Аккаунт подключён' : 'Войти для синхронизации'}</h2><p>{enabled ? 'Бесплатный Supabase подключает Windows и macOS к одному прогрессу.' : 'Сейчас работает локальный режим. Добавь ключи Supabase, чтобы включить облако.'}</p></div></div><div className="account-layout"><div className="panel account-panel"><div className="sync-status"><span className={enabled ? 'status-dot online' : 'status-dot'}></span><b>{enabled ? 'Supabase доступен' : 'Локальный режим'}</b></div>{email ? <><div className="account-email">{email}</div><p className="muted-copy">Новые уникальные решения будут отправляться после сканирования.</p><button className="ghost-button account-action" onClick={onLogout}>Выйти из аккаунта</button></> : <><label>Email<input type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com"/></label><label>Пароль<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Минимум 6 символов"/></label><div className="auth-actions"><button className="primary-button" disabled={!enabled||busy} onClick={onLogin}>Войти</button><button className="ghost-button" disabled={!enabled||busy} onClick={onRegister}>Создать аккаунт</button></div></>}{message && <div className="auth-message">{message}</div>}</div><div className="panel device-panel"><span className="panel-kicker">Это устройство</span><h3>Локальный кэш</h3><p>До синхронизации приложение работает автономно. Идентификатор устройства используется только для различения источников решений.</p><code>{deviceId || 'создаётся при запуске'}</code><div className="device-stat"><strong>{lastScanSolutions.length}</strong><span>вариантов в последнем сканировании</span></div></div></div></div> }
function Reports({solved,covered,counts,results}:{solved:number;covered:number;counts:number[];results:Result[]}) { const exportPdf=async()=>{await window.electronAPI?.exportPdf({ solved, covered, counts, results })}; const downloadCsv=()=>{const csv=['Номер задания,Количество решений',...counts.map((c,i)=>`${i+1},${c}`)].join('\n');const blob=new Blob([`\uFEFF${csv}`],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='egehub-report.csv';a.click();URL.revokeObjectURL(a.href)};return <div className="page"><div className="page-intro"><div><span className="eyebrow">Экспорт</span><h2>Сохрани свой прогресс</h2><p>Скачай таблицу решений или подготовь данные для PDF-отчёта.</p></div></div><div className="report-cards"><div className="report-card"><FileDown size={24}/><div><h3>CSV-таблица</h3><p>Задание и количество найденных решений.</p></div><button className="primary-button" onClick={downloadCsv}>Скачать CSV</button></div><div className="report-card muted-report"><Sparkles size={24}/><div><h3>PDF-отчёт</h3><p>Графики и история пробников — следующий этап.</p></div><button className="primary-button" onClick={exportPdf}>Скачать PDF</button></div></div><div className="report-summary"><Metric icon={<BookOpen/>} label="Всего решений" value={String(solved)} note="по всем 27 заданиям" tone="blue"/><Metric icon={<Target/>} label="Покрыто типов" value={`${covered}/27`} note="есть хотя бы одно решение" tone="violet"/><Metric icon={<Trophy/>} label="Пробников" value={String(results.length)} note="сохранено локально" tone="orange"/></div></div> }
