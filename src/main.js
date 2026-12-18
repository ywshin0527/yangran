import * as THREE from 'three/webgpu';
import { Engine } from './engine.js';
import { Input, isTouch } from './input.js';
import { TouchControls } from './touch.js';
import { Cutscene } from './cutscene.js';
import { MapStory } from './mapstory.js';
import { Sound } from './audio.js';
import { HUD, showScreen, hideScreen } from './hud.js';
import { NavalChapter } from './naval.js';
import { SiegeChapter } from './siege.js';

const canvas = document.getElementById( 'c' );
const engine = new Engine( canvas );
const input = new Input( canvas );
const sound = new Sound();
const hud = new HUD();
const touch = new TouchControls( input );
const ctx = { engine, input, sound, hud, touch };
let cutscene = null;
const mapStory = new MapStory();
if ( document.fonts ) for ( const f of [ '40px "Nanum Brush Script"', '700 20px "Noto Serif KR"', '900 20px "Noto Serif KR"' ] ) document.fonts.load( f, '전쟁의씨앗明朝鮮日本' ).catch( () => {} );

let chapter = null;
let paused = false;
const total = { ch1: null, ch2: null };

function setChapter( C, mode ) {

	if ( cutscene ) {

		const c = cutscene; cutscene = null; c.onEnd = () => {}; c.skip();

	}

	if ( chapter ) chapter.dispose();
	chapter = new C( ctx );
	chapter.start( mode );
	return chapter;

}

/* ------------------------------------------------------------------ screens */

function titleScreen() {

	hud.show( false );
	touch.show( false );
	input.exitLock();
	if ( ! ( chapter instanceof NavalChapter ) || chapter.state !== 'attract' ) setChapter( NavalChapter, 'attract' );
	sound.setAmbient( 'sea' );
	const el = showScreen( `
		<div class="title-wrap">
			<div class="title-main">兩亂</div>
			<div class="title-side">
				<h1>양란 <span class="title-seal">守</span><small>조선의 수호자 · 1592 — 1636</small></h1>
				<p>임진왜란과 병자호란, 조선을 뒤흔든 두 번의 전란.<br>바다에서는 거북선으로, 산성에서는 각궁과 화차로 나라를 지켜라.</p>
				<div class="chapters">
					<button class="chapter-card" data-go="1"><div class="num">壹</div><div><b>제1장 · 한산도 대첩</b><span>임진왜란 1592 — 거북선 해전</span></div></button>
					<button class="chapter-card" data-go="2"><div class="num">貳</div><div><b>제2장 · 남한산성</b><span>병자호란 1636 — 혹한의 농성전</span></div></button>
				</div>
			</div>
		</div>` );
	el.querySelectorAll( '[data-go]' ).forEach( ( b ) => b.addEventListener( 'click', () => {

		sound.unlock();
		sound.drum( true );
		b.dataset.go === '1' ? intro1() : intro2();

	} ) );

}

const CONTROLS1 = `
	<kbd>W / S</kbd><span>노 젓기 (전진 / 후진)</span>
	<kbd>A / D</kbd><span>방향 전환</span>
	<kbd>SPACE · 좌클릭</kbd><span>용두포 — 뱃머리 정면 포격 (바다 위 고리가 탄착 지점)</span>
	<kbd>Q / E</kbd><span>좌현 / 우현 일제사격 — 배를 옆으로 돌려 측면을 겨눠라</span>
	<kbd>SHIFT</kbd><span>돌격 — 가속하여 쇠못 등판과 용머리로 적선을 들이받는다 (충파)</span>
	<kbd>우클릭 드래그 · 휠</kbd><span>시점 회전 · 확대/축소</span>
	${isTouch ? '<kbd>터치</kbd><span>왼쪽 조이스틱: 위로 밀면 전진, 좌우로 방향 전환 · 오른쪽 버튼: 용두포/좌현/우현/돌격 · 화면 드래그: 시점</span>' : ''}
	<kbd>게임패드</kbd><span>왼쪽 스틱 이동 · 오른쪽 스틱 시점 · A/RT 용두포 · LB/RB 좌우현 · X 돌격</span>`;

const CONTROLS2 = `
	<kbd>마우스</kbd><span>시점 (화면 클릭 시 커서 고정, ESC 해제) · 방향키/WASD 도 가능</span>
	<kbd>좌클릭 (누르기 → 놓기)</kbd><span>각궁 — 길게 당길수록 멀리, 세게 날아간다. 화살은 중력으로 떨어진다</span>
	<kbd>우클릭</kbd><span>조준 (확대)</span>
	<kbd>F</kbd><span>신기전 화차 — 조준한 곳에 로켓 화살 18발 일제 사격</span>
	<kbd>아래를 보기</kbd><span>여장 너머로 몸을 내밀어 사다리를 오르는 적을 노려라</span>
	${isTouch ? '<kbd>터치</kbd><span>화면 드래그 또는 왼쪽 조이스틱으로 조준 · 「활」 버튼을 누르고 있다가 떼면 발사 · 신기전 · 확대</span>' : ''}
	<kbd>게임패드</kbd><span>스틱 조준 · RT 활 당기기/놓기 · LT 확대 · Y/B 신기전</span>`;

function playCutscene( shots, next ) {

	hideScreen();
	hud.show( false );
	touch.show( false );
	cutscene = new Cutscene( chapter.camera, shots, { sound, onEnd: () => {

		cutscene = null;
		next();

	} } );

}

function intro1() {

	setChapter( NavalChapter, 'cinema' );
	sound.setDrums( false );
	playCutscene( [ ...mapStory.shots(), ...chapter.cinemaShots() ], briefing1 );

}

function briefing1() {

	const el = showScreen( `
		<div class="scroll">
			<div class="era">壬辰倭亂 · 1592</div>
			<h2>한산도 대첩<span class="hanja">閑山島大捷</span></h2>
			<div class="story">
				일본을 통일한 도요토미 히데요시는 명나라 정복을 꿈꾸며 조선에 <em>"명으로 가는 길을 빌려 달라(정명가도)"</em>고 요구하였다.
				조선이 이를 거절하자, 1592년 4월 왜군 15만여 명이 부산포에 상륙하였다 — <em>임진왜란</em>의 시작이다.
				한양은 20일 만에 함락되었으나, 남해의 바다만은 무너지지 않았다.<br><br>
				음력 7월 8일, 전라좌수사 <em>이순신</em>은 견내량에 모인 왜 수군을 넓은 한산도 앞바다로 끌어내려 한다.
				그대는 <em>귀선(龜船)</em>, 곧 거북선의 돌격장이다.
				<ol class="missions">
					<li><b>유인(誘引)</b> — 견내량의 적에게 포를 쏘아 도발한 뒤, 학익진 안으로 끌고 와라.</li>
					<li><b>백성 구출</b> — 왜 소선에 쫓기는 피란민 뗏목에 다가가 구하라. 세 척을 잃으면 실패.</li>
					<li><b>기함 추격</b> — 아타케부네가 불리해지면 달아난다. 바다 끝으로 빠져나가기 전에 격침하라.</li>
				</ol>
			</div>
			<div class="controls">${CONTROLS1}</div>
			<div class="actions"><button class="btn" id="go">출 정</button><button class="btn ghost" id="replay">이야기 다시 보기</button><button class="btn ghost" id="back">돌아가기</button></div>
		</div>`, { center: true } );
	el.querySelector( '#go' ).onclick = () => {

		hideScreen();
		sound.unlock();
		setChapter( NavalChapter, 'play' ).onEnd = ( r ) => result1( r );

	};

	el.querySelector( '#replay' ).onclick = intro1;
	el.querySelector( '#back' ).onclick = titleScreen;

}

function statsHTML( s, extra = '' ) {

	const acc = s.shots ? Math.round( Math.min( 1, s.hits / s.shots ) * 100 ) : 0;
	const mm = Math.floor( s.time / 60 ), ss = Math.floor( s.time % 60 );
	return `<div class="stats">
		<div><b>${s.kills}</b>${extra || '격파'}${s.rescued != null ? ` · 구출 ${s.rescued}` : ''}</div>
		<div><b>${acc}%</b>명중률</div>
		<div><b>${s.score}</b>점수 · ${mm}분 ${ss}초</div>
	</div>`;

}

function result1( r ) {

	hud.show( false );
	if ( r.win ) total.ch1 = r.stats;
	const el = showScreen( `
		<div class="scroll">
			<div class="era">壬辰倭亂 · 1592</div>
			<h2>${r.win ? '한산대첩(閑山大捷)' : '귀선 침몰'}</h2>
			${statsHTML( r.stats, '적선 격침' )}
			<div class="story">${r.win
		? `유인에 걸려든 왜 수군을 학익진이 에워쌌고, 피란민 ${r.stats.rescued}척을 구해 냈으며, 달아나던 적 기함마저 바다에 가라앉혔다.`
		: `${r.reason || '거북선이 쓰러졌다.'} (임무 ${( r.mission ?? 0 ) + 1}) 그러나 싸움은 아직 끝나지 않았다.`}</div>
			<div class="note">※ 실제 한산도 대첩에서 조선 수군은 왜선 59척을 격파·나포하였다. 진주대첩·행주대첩과 함께 임진왜란 3대첩으로 꼽히며,
			이 승리로 조선은 남해의 제해권을 지켜 왜군의 수륙병진 전략을 좌절시켰다.</div><br>
			<div class="actions">
				${r.win ? '<button class="btn" id="next">제2장으로</button>' : '<button class="btn" id="retry">다시 도전</button>'}
				<button class="btn ghost" id="title">타이틀</button>
			</div>
		</div>`, { center: true } );
	const n = el.querySelector( '#next' );
	if ( n ) n.onclick = intro2;
	const rt = el.querySelector( '#retry' );
	if ( rt ) rt.onclick = () => {

		hideScreen();
		setChapter( NavalChapter, 'play' ).onEnd = result1;

	};

	el.querySelector( '#title' ).onclick = titleScreen;

}

function intro2() {

	setChapter( SiegeChapter, 'cinema' );
	sound.setDrums( false );
	playCutscene( chapter.cinemaShots(), briefing2 );

}

function briefing2() {

	const el = showScreen( `
		<div class="scroll">
			<div class="era">丙子胡亂 · 1636</div>
			<h2>남한산성<span class="hanja">南漢山城</span></h2>
			<div class="story">
				임진왜란이 끝나고 40여 년. 만주에서 일어난 후금은 국호를 <em>청(淸)</em>으로 고치고 조선에 군신(君臣)의 예를 요구하였다.
				조선이 이를 거부하자, 1636년 12월 청 태종 <em>홍타이지</em>는 10만이 넘는 대군을 이끌고 압록강을 건넜다.<br><br>
				청의 기병은 불과 며칠 만에 한양 가까이 이르렀고, 강화도로 향하던 <em>인조</em>는 길이 막혀 <em>남한산성</em>으로 들어갔다.
				성 안의 군사는 1만 3천여 명, 식량은 50일을 버틸 만큼뿐이었다.<br><br>
				그대는 성첩을 지키는 궁수다. 눈보라 속에서 <em>각궁</em>과 <em>신기전 화차</em>로 성벽에 다가오는 청군을 막아내라.
			</div>
			<div class="controls">${CONTROLS2}</div>
			<div class="actions"><button class="btn" id="go">성벽으로</button><button class="btn ghost" id="replay">이야기 다시 보기</button><button class="btn ghost" id="back">돌아가기</button></div>
		</div>`, { center: true } );
	el.querySelector( '#go' ).onclick = () => {

		hideScreen();
		sound.unlock();
		setChapter( SiegeChapter, 'play' ).onEnd = result2;
		input.requestLock();

	};

	el.querySelector( '#replay' ).onclick = intro2;
	el.querySelector( '#back' ).onclick = titleScreen;

}

function result2( r ) {

	hud.show( false );
	if ( ! r.win ) {

		const el = showScreen( `
			<div class="scroll">
				<div class="era">丙子胡亂 · 1636</div>
				<h2>성벽 붕괴</h2>
				${statsHTML( r.stats, '청군 처치' )}
				<div class="story">성벽이 무너지고 청군이 성 안으로 밀려들었다. 다시 성첩에 서라.</div>
				<div class="actions"><button class="btn" id="retry">다시 도전</button><button class="btn ghost" id="title">타이틀</button></div>
			</div>`, { center: true } );
		el.querySelector( '#retry' ).onclick = () => {

			hideScreen();
			setChapter( SiegeChapter, 'play' ).onEnd = result2;
			input.requestLock();

		};

		el.querySelector( '#title' ).onclick = titleScreen;
		return;

	}

	total.ch2 = r.stats;
	playCutscene( chapter.beginEnding(), () => finalScreen( r ) );

}

function finalScreen( r ) {

	const score = ( total.ch1 ? total.ch1.score : 0 ) + r.stats.score;
	const el = showScreen( `
		<div class="scroll">
			<div class="era">兩亂 · 그 후</div>
			<h2>역사의 기록<span class="hanja">歷史</span></h2>
			${statsHTML( r.stats, '청군 처치' )}
			<div class="story">
				그대는 성벽을 지켜냈다. 그러나 실제 역사에서 남한산성의 싸움은 칼이 아닌 굶주림과 추위로 끝이 났다.<br><br>
				47일간의 농성 끝에 식량이 바닥나고 강화도마저 함락되자, 1637년 1월 30일(음력) 인조는 성 밖으로 나와
				삼전도에서 청 태종에게 세 번 절하고 아홉 번 머리를 조아려 항복하였다 — <em>삼전도의 굴욕</em>이다.<br><br>
				임진왜란과 병자호란, 두 차례의 큰 전란 <em>양란(兩亂)</em>은 조선 사회를 크게 바꾸어 놓았다.
				그러나 바다와 성벽에서 끝까지 싸운 이름 없는 이들의 항전은 오늘까지 기억되고 있다.
			</div>
			<div class="note">총점 <b>${score}</b> 점 ${total.ch1 ? '' : '(제1장 기록 없음)'} · 남은 성벽 ${Math.ceil( r.fortress )}%</div><br>
			<div class="actions"><button class="btn" id="title">처음으로</button></div>
		</div>`, { center: true } );
	el.querySelector( '#title' ).onclick = titleScreen;

}

/* ------------------------------------------------------------------ boot */

document.getElementById( 'muteBtn' ).onclick = ( e ) => {

	sound.unlock();
	e.currentTarget.classList.toggle( 'off', sound.toggleMute() );

};

window.addEventListener( 'pointerdown', () => sound.unlock() );
window.addEventListener( 'keydown', ( e ) => {

	if ( e.code === 'KeyP' && chapter && chapter.state === 'play' ) {

		paused = ! paused;
		hud.banner( paused ? '일시정지' : '', paused ? 'P 키로 계속' : '', paused ? 9999 : 0.01 );

	}

} );

async function boot() {

	const tag = document.getElementById( 'rendererTag' );
	try {

		const gpu = await engine.init();
		tag.textContent = gpu ? 'Three.js r' + THREE.REVISION + ' · WebGPU' : 'Three.js r' + THREE.REVISION + ' · WebGL 2 (WebGPU 미지원 브라우저 — 대체 렌더링)';

	} catch ( err ) {

		document.querySelector( '#loading p' ).textContent = '그래픽을 초기화할 수 없습니다: ' + err.message;
		throw err;

	}

	titleScreen();
	const clock = new THREE.Timer();
	engine.renderer.setAnimationLoop( ( time ) => {

		clock.update( time );
		const dt = Math.min( clock.getDelta(), 1 / 20 );
		input.poll();
		if ( cutscene && ( input.hit( 'Enter' ) || input.hit( 'Escape' ) || input.hit( 'PadConfirm' ) ) ) cutscene.skip();
		else if ( ! document.getElementById( 'screen' ).classList.contains( 'hidden' ) && ( input.hit( 'Enter' ) || input.hit( 'PadConfirm' ) ) ) {

			const b = document.querySelector( '#screen .btn, #screen .chapter-card' );
			if ( b ) b.click();

		}

		if ( input.hit( 'KeyP' ) && input.padKeys.has( 'KeyP' ) && chapter && chapter.state === 'play' ) {

			paused = ! paused;
			hud.banner( paused ? '일시정지' : '', paused ? 'P / Start 로 계속' : '', paused ? 9999 : 0.01 );

		}

		if ( chapter && ! paused ) chapter.update( dt );
		if ( cutscene ) cutscene.update( dt );
		hud.update( dt );
		sound.update( dt );
		engine.render( dt );
		input.endFrame();

	} );

	const loading = document.getElementById( 'loading' );
	loading.style.opacity = 0;
	setTimeout( () => loading.remove(), 900 );

	// handle for automated testing / debugging
	window.__yangran = { engine, get cutscene() {

		return cutscene;

	}, get chapter() {

		return chapter;

	}, intro1, intro2, mapStory, setChapter, NavalChapter, SiegeChapter, input };

}

boot();
