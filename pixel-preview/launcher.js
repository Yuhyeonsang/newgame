import {connect} from './auth.js';

const $ = id => document.getElementById(id);
const main = document.querySelector('main');
const room = $('room');
let auth, signed = false, guest = false, busy = false, ready = false;
let message = '로그인 상태 확인 중…';

function render() {
  const inside = signed || guest;
  $('login').hidden = inside;
  $('lobby').hidden = !inside;
  $('mode').textContent = signed ? 'Google 로그인 · 로비' : '게스트 · 로비';
  $('leave').textContent = signed ? '로그아웃' : '로그인 화면으로';
  $('google').disabled = !ready || busy;
  $('guest').disabled = $('leave').disabled = $('start').disabled = busy;
  $('status').textContent = guest ? '' : message;
}

function stopRoom() {
  room.querySelector('iframe')?.remove();
  room.hidden = true;
  main.hidden = false;
}

function observed(active) {
  ready = true;
  message = '';
  if (signed && !active) stopRoom();
  signed = active;
  if (signed) guest = false;
  render();
}

function failed() {
  ready = false;
  message = 'Google 연결 실패. 새로고침하거나 게스트로 입장해 주세요.';
  render();
}

async function changeSession(login) {
  busy = true;
  message = login ? 'Google 로그인 중…' : '로그아웃 중…';
  render();
  try {
    if (login) await auth.login();
    else await auth.logout();
  } catch {
    message = login ? '로그인을 완료하지 못했습니다. 팝업 허용 여부를 확인해 주세요.' : '로그아웃을 다시 시도해 주세요.';
  } finally {
    busy = false;
    render();
  }
}

$('google').onclick = () => changeSession(true);
$('guest').onclick = () => { guest = true; render(); $('start').focus(); };
$('leave').onclick = () => {
  if (signed) return changeSession(false);
  guest = false;
  render();
  $('guest').focus();
};
$('start').onclick = () => {
  if ((!guest && !signed) || !room.hidden) return;
  const frame = document.createElement('iframe');
  frame.title = '1인 사냥';
  frame.src = './hunt.html';
  main.hidden = true;
  room.hidden = false;
  room.prepend(frame);
  frame.focus();
};
$('back').onclick = () => { stopRoom(); $('start').focus(); };
connect(observed,failed).then(client => { auth = client; }).catch(failed);
