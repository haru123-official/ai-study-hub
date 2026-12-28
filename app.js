// AI STUDY HUB — browser-local AI with WebLLM
const $ = (id) => document.getElementById(id);

function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === `page-${name}`));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  window.scrollTo({top: 0, behavior: 'smooth'});
}
document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => showPage(b.dataset.page)));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showPage(b.dataset.go)));

const now = new Date();
$('today-date').textContent = new Intl.DateTimeFormat('ja-JP', {year:'numeric', month:'long', day:'numeric', weekday:'short'}).format(now);

// Browser-local AI engine. No API key and no server-side inference.
const MODEL_ID = 'Qwen3-0.6B-q4f16_1-MLC';
let aiEngine = null;
let aiLoading = false;
let chat = [];
try { chat = JSON.parse(localStorage.getItem('ash_chat') || '[]'); } catch {}

function setAIStatus(message) {
  if ($('ai-status')) $('ai-status').textContent = message;
  if ($('chat-ai-status')) $('chat-ai-status').textContent = message;
  ['ai-load','ai-load-chat'].forEach(id => {
    const button = $(id);
    if (button) {
      button.disabled = aiLoading || !!aiEngine;
      button.textContent = aiEngine ? 'AI起動済み' : (aiLoading ? '起動中…' : 'AIを起動');
    }
  });
}
async function loadAI() {
  if (aiEngine) return aiEngine;
  if (aiLoading) {
    setAIStatus('AIモデルを準備しています。しばらくお待ちください。');
    return null;
  }
  if (!('gpu' in navigator)) {
    setAIStatus('このブラウザではWebGPUを利用できません。最新版のChromeまたはEdgeでお試しください。');
    return null;
  }
  aiLoading = true;
  setAIStatus('AIライブラリを読み込んでいます…');
  try {
    const webllm = await import('https://esm.run/@mlc-ai/web-llm');
    setAIStatus('AIモデルをダウンロード・準備しています。初回は時間がかかります。');
    aiEngine = await webllm.CreateMLCEngine(MODEL_ID, {
      initProgressCallback: (progress) => {
        const pct = Number.isFinite(progress.progress) ? Math.round(progress.progress * 100) : null;
        const detail = progress.text || 'モデルを準備しています';
        setAIStatus(pct === null ? detail : `AIモデルを準備中… ${pct}%`);
      }
    });
    setAIStatus('AI起動済み · この端末内で回答を生成します');
    return aiEngine;
  } catch (error) {
    console.error(error);
    aiEngine = null;
    const message = String(error?.message || error);
    if (/webgpu|adapter|gpu/i.test(message)) {
      setAIStatus('GPUを利用できませんでした。Chrome/Edgeの更新、GPUドライバー、端末の対応状況をご確認ください。');
    } else {
      setAIStatus('AIを起動できませんでした。通信環境・空き容量・ブラウザ対応を確認して再試行してください。');
    }
    return null;
  } finally {
    aiLoading = false;
    setAIStatus(aiEngine ? 'AI起動済み · この端末内で回答を生成します' : ($('ai-status')?.textContent || 'AI未起動'));
  }
}
$('ai-load')?.addEventListener('click', loadAI);
$('ai-load-chat')?.addEventListener('click', loadAI);

async function askAI(messages, purpose='chat') {
  const engine = aiEngine || await loadAI();
  if (!engine) throw new Error('AIを起動できませんでした。画面のAIステータスを確認してください。');
  const system = purpose === 'study'
    ? 'あなたは日本語で説明する学生向け学習アシスタントです。年齢にふさわしく安全に対応してください。難しい言葉は説明し、答えだけでなく考え方を段階的に示してください。問題文に情報が足りない場合は確認してください。確信がない内容は断定せず、教科書や先生にも確認するよう促してください。危険行為や不適切な内容の手順は教えないでください。'
    : 'あなたは学生向けの日本語AI会話アシスタントです。自然で落ち着いた会話をしてください。趣味、日常の話、軽い相談、気分転換に対応します。相手は未成年の可能性があるため、年齢にふさわしい安全な内容にし、個人情報を尋ねないでください。危険な行為や不適切な要求には協力しないでください。深刻な悩みには、信頼できる大人に相談することも勧めてください。';
  const result = await engine.chat.completions.create({
    messages: [{role:'system', content:system}, ...messages],
    temperature: 0.7,
    max_tokens: 500
  });
  return result.choices?.[0]?.message?.content?.trim() || '回答を生成できませんでした。もう一度お試しください。';
}

// Local task planner
let tasks = [];
try { tasks = JSON.parse(localStorage.getItem('ash_tasks') || '[]'); } catch {}
function saveTasks(){ localStorage.setItem('ash_tasks', JSON.stringify(tasks)); renderTasks(); }
function renderTasks(){
  const list = $('task-list');
  list.innerHTML = '';
  if (!tasks.length) list.innerHTML = '<div class="empty-state">まだタスクがありません。<br>左のフォームから追加できます。</div>';
  tasks.forEach((task, index) => {
    const row = document.createElement('div'); row.className = 'task-item';
    const check = document.createElement('input'); check.type='checkbox'; check.checked=task.done; check.setAttribute('aria-label','完了');
    check.addEventListener('change',()=>{tasks[index].done=check.checked;saveTasks();});
    const name = document.createElement('span'); name.className='task-name'+(task.done?' done':''); name.textContent=task.name;
    const cat = document.createElement('span'); cat.className='task-category'; cat.textContent=task.subject;
    const del = document.createElement('button'); del.className='delete-task'; del.textContent='×'; del.setAttribute('aria-label','削除');
    del.addEventListener('click',()=>{tasks.splice(index,1);saveTasks();});
    row.append(check,name,cat,del); list.append(row);
  });
  const completed = tasks.filter(t=>t.done).length;
  $('task-count').textContent = `${tasks.length} TASKS`;
  $('task-progress').textContent = `${completed}/${tasks.length}`;
  $('progress-fill').style.width = tasks.length ? `${completed/tasks.length*100}%` : '0%';
  $('progress-message').textContent = tasks.length ? (completed===tasks.length ? '今日のタスクをすべて完了しました。' : '自分のペースで、ひとつずつ進めましょう。') : '学習計画にタスクを追加してみましょう。';
}
$('task-form').addEventListener('submit', e=>{
  e.preventDefault(); const name=$('task-input').value.trim(); if(!name)return;
  tasks.push({name,subject:$('task-subject').value,done:false});
  $('task-input').value=''; saveTasks();
});
renderTasks();

// AI study assistant
$('make-study').addEventListener('click', async ()=>{
  const subject=$('subject').value, question=$('question').value.trim();
  if(!question){$('question').focus();return;}
  const button=$('make-study'); button.disabled=true; button.textContent='AIが考えています…';
  $('study-output').hidden=false; $('study-result').textContent='AIを準備しています。初回はモデルの読み込みに時間がかかります。';
  try {
    const answer=await askAI([{role:'user',content:`教科：${subject}\n質問：${question}\n\n基礎から順番に、途中式や考え方を含めて説明してください。最後に理解確認の短い問題を1問つけてください。`}], 'study');
    $('study-result').textContent=answer;
  } catch(error) {
    $('study-result').textContent=error.message || 'AIの起動に失敗しました。';
  } finally {
    button.disabled=false; button.innerHTML='AIに質問する <span>→</span>';
  }
});
$('copy-study').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($('study-result').textContent);$('copy-study').textContent='コピーしました';setTimeout(()=>$('copy-study').textContent='コピー',1500);}
  catch{$('copy-study').textContent='コピーできません';}
});

// Local conversation history
function renderChat(){
  const area=$('chat-messages'); area.innerHTML='';
  const intro=document.createElement('div');intro.className='bubble assistant';intro.textContent='こんにちは。AIを起動すると、ここで自由に会話できます。初回はモデルのダウンロードに時間がかかります。';area.append(intro);
  chat.forEach(m=>{const b=document.createElement('div');b.className='bubble '+m.role;b.textContent=m.text;area.append(b);});
  area.scrollTop=area.scrollHeight;
}
async function sendChat(value) {
  chat.push({role:'user',text:value}); chat=chat.slice(-30); localStorage.setItem('ash_chat',JSON.stringify(chat)); renderChat();
  const area=$('chat-messages'); const pending=document.createElement('div');pending.className='bubble assistant';pending.textContent='AIが回答を考えています…';area.append(pending);area.scrollTop=area.scrollHeight;
  try {
    const history=chat.slice(-12).map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.text}));
    const reply=await askAI(history,'chat');
    pending.textContent=reply;
    chat.push({role:'assistant',text:reply});chat=chat.slice(-30);localStorage.setItem('ash_chat',JSON.stringify(chat));
  } catch(error) {
    pending.textContent=error.message || 'AIの回答を取得できませんでした。';
  }
  area.scrollTop=area.scrollHeight;
}
$('chat-form').addEventListener('submit',async e=>{
  e.preventDefault();const input=$('chat-input');const value=input.value.trim();if(!value)return;
  input.value='';const submit=$('chat-form').querySelector('button');submit.disabled=true;
  await sendChat(value);submit.disabled=false;input.focus();
});
renderChat();
setAIStatus('AI未起動 · AIを起動してから質問できます');

// 25-minute focus timer
let remaining=25*60, timerId=null;
function paintTimer(){$('timer-display').textContent=`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;}
$('timer-start').addEventListener('click',()=>{
  if(timerId){clearInterval(timerId);timerId=null;$('timer-start').textContent='再開';return;}
  $('timer-start').textContent='一時停止';
  timerId=setInterval(()=>{remaining--;paintTimer();if(remaining<=0){clearInterval(timerId);timerId=null;$('timer-start').textContent='もう一度';}},1000);
});
$('timer-reset').addEventListener('click',()=>{if(timerId)clearInterval(timerId);timerId=null;remaining=25*60;paintTimer();$('timer-start').textContent='スタート';});
paintTimer();
