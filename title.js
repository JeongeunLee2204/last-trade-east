import { LEVELS } from './ai.js';
import { sfx } from './audio.js';
const el = () => document.querySelector('#title');
const HINT = ['상대가 자주 망설이고, 나를 덜 노린다. 거래도 후하게 받는다.', '상대가 제 실속을 챙기며 고르게 겨룬다.', '상대가 실수 없이 움직이고, 앞서가는 사람을 집중해서 막는다.'];
const CREDIT = `<div class="sheet wide"><h2>크레딧</h2>
<p>본 게임은 클라우스 토이버(Klaus Teuber)가 디자인한 보드게임 〈카탄(CATAN)〉의 기본 규칙을 참고하여 제작한 비공식 게임입니다.</p>
<p>영리를 목적으로 하지 않는 개인 취미 프로젝트이며, 판매·광고·후원 등 어떠한 형태의 수익 활동에도 사용하지 않습니다.</p>
<p>CATAN의 명칭과 상표, 관련 저작물에 대한 권리는 CATAN GmbH를 비롯한 각 권리자에게 있습니다. 본 프로젝트는 해당 권리자와 제휴 관계가 없으며, 승인이나 후원을 받지 않았습니다.</p>
<p>게임의 배경과 등장인물, 그래픽은 본 프로젝트를 위해 새로 제작하였습니다. 등장인물은 모두 가상의 인물입니다.</p>
<table><tr><td>원작 게임 디자인</td><td>Klaus Teuber</td></tr><tr><td>3D 렌더링</td><td>three.js (MIT)</td></tr><tr><td>서체</td><td>Pretendard (SIL OFL 1.1)</td></tr></table>
<button class="btn main" data-go="main" data-key="Esc">돌아가기</button></div>`;
export function showTitle({ onStart, onTutorial }) {
  const box = el(), draw = (page) => {
    box.hidden = false;
    if (page === 'credit') box.innerHTML = CREDIT;
    else box.innerHTML = `<div class="menu"><h1>마지막 거래</h1><nav>${page === 'level'
      ? LEVELS.map((l, i) => `<button data-lv="${i}" data-key="${i + 1}">${l.name}<small>${HINT[i]}</small></button>`).join('') + '<button class="back" data-go="main" data-key="Esc">돌아가기</button>'
      : '<button data-go="level" data-key="1">게임 시작</button><button data-go="tut" data-key="2">튜토리얼</button><button data-go="credit" data-key="3">크레딧</button>'}</nav></div>`;
  };
  box.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return; sfx.click();
    if (b.dataset.lv) { box.hidden = true; return onStart(+b.dataset.lv); }
    if (b.dataset.go === 'tut') { box.hidden = true; return onTutorial(); }
    draw(b.dataset.go);
  };
  draw('main');
  return draw;
}
