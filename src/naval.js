import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { Ocean } from './ocean.js';
import { FX, rand, clamp, angleDiff } from './fx.js';
import { turtleShip, panokseon, sekibune, atakebune, island, animateOars, refugeeRaft } from './models.js';
import { V, lerpV } from './cutscene.js';

const G = 9.8;
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

/* 1장은 세 개의 임무로 이루어진다: 유인 → 백성 구출 → 기함 추격 */
const MISSIONS = [
	{ id: 'lure', title: '임무 1 · 유인(誘引)', sub: '견내량의 적을 넓은 바다로 끌어내라' },
	{ id: 'rescue', title: '임무 2 · 백성 구출', sub: '왜 소선에 쫓기는 피란민 뗏목을 구하라' },
	{ id: 'boss', title: '임무 3 · 기함 추격', sub: '와키자카의 아타케부네를 놓치지 마라' },
];
const LURE_POINT = { x: 0, z: - 95 };
const RAFTS = [ [ - 230, - 250 ], [ 235, - 200 ], [ - 110, - 430 ], [ 320, - 420 ], [ 70, - 520 ] ];
const ESCAPES = [ { x: 60, z: - 625 }, { x: - 590, z: - 180 }, { x: 600, z: 100 }, { x: - 330, z: 520 } ];

const TYPES = {
	kobaya: { hp: 3, speed: 7.5, make: () => {

		const s = sekibune(); s.scale.setScalar( 0.72 ); s.userData.dims = { halfL: 7.2, halfW: 1.9, height: 4 }; return s;

	}, guns: 1, range: 85, score: 100 },
	seki: { hp: 7, speed: 5.8, make: sekibune, guns: 2, range: 95, score: 200 },
	boss: { hp: 60, speed: 3.6, make: atakebune, guns: 4, range: 130, score: 2000, cannon: true },
};

const ISLANDS = [
	{ x: - 420, z: 180, r: 140, h: 90, seed: 1 }, // 한산도
	{ x: 520, z: - 160, r: 110, h: 70, seed: 3 },
	{ x: - 160, z: - 760, r: 160, h: 110, seed: 5 },
	{ x: 330, z: - 720, r: 120, h: 80, seed: 7 },
	{ x: 240, z: 430, r: 70, h: 45, seed: 9 },
	{ x: 190, z: - 300, r: 34, h: 24, seed: 11 },
	{ x: - 260, z: - 330, r: 28, h: 18, seed: 13 },
	{ x: - 650, z: - 380, r: 150, h: 120, seed: 15 },
	{ x: 760, z: 300, r: 180, h: 130, seed: 17 },
];

export class NavalChapter {

	constructor( { engine, input, sound, hud, touch } ) {

		this.engine = engine; this.input = input; this.sound = sound; this.hud = hud; this.touch = touch;
		this.cineFire = false;
		this.onEnd = () => {};
		this.t = 0;

		const scene = this.scene = new THREE.Scene();
		const camera = this.camera = new THREE.PerspectiveCamera( 55, innerWidth / innerHeight, 0.5, 6000 );
		camera.position.set( 0, 20, 60 );

		// --- sky & light: late afternoon on the South Sea, 1592.7.8
		const sunDir = new THREE.Vector3().setFromSphericalCoords( 1, THREE.MathUtils.degToRad( 90 - 16 ), THREE.MathUtils.degToRad( 125 ) );
		this.sunDir = sunDir;
		const sky = new SkyMesh();
		sky.scale.setScalar( 5000 );
		sky.turbidity.value = 4.5;
		sky.rayleigh.value = 1.6;
		sky.mieCoefficient.value = 0.006;
		sky.mieDirectionalG.value = 0.85;
		sky.sunPosition.value.copy( sunDir );
		if ( sky.cloudCoverage ) {

			sky.cloudCoverage.value = 0.45; sky.cloudDensity.value = 0.5;

		}

		scene.add( sky );
		scene.fog = new THREE.Fog( 0x9fb2bf, 300, 1900 );

		const hemi = new THREE.HemisphereLight( 0xbcd3e6, 0x2a3c40, 1.4 );
		scene.add( hemi );
		const sun = this.sun = new THREE.DirectionalLight( 0xffe2b8, 3.2 );
		sun.castShadow = true;
		sun.shadow.mapSize.set( 2048, 2048 );
		const sc = sun.shadow.camera;
		sc.left = sc.bottom = - 70; sc.right = sc.top = 70; sc.near = 1; sc.far = 500;
		sun.shadow.bias = - 0.0005;
		sun.shadow.normalBias = 0.05;
		scene.add( sun, sun.target );

		this.ocean = new Ocean( scene, { sunDir, deep: 0x082636, shallow: 0x1d6c74, horizon: 0xc7d0d2, zenith: 0x5d86a8 } );

		for ( const is of ISLANDS ) {

			const m = island( is.r, is.h, is.seed );
			m.position.set( is.x, 0, is.z );
			scene.add( m );

		}

		this.fx = new FX( scene );

		// --- player 거북선
		this.player = {
			obj: turtleShip(), x: 0, z: 40, yaw: Math.PI, speed: 0, throttle: 0, hp: 100, maxHp: 100,
			cdFront: 0, cdPort: 0, cdStar: 0, cdRam: 0, boost: 0, lastHit: 99, roll: 0,
		};
		scene.add( this.player.obj );

		// --- allies 학익진 (crane-wing formation)
		this.allies = [];
		const C = new THREE.Vector2( 0, - 210 ), R = 175;
		for ( let i = 0; i < 7; i ++ ) {

			const phi = THREE.MathUtils.degToRad( - 72 + 144 * ( i / 6 ) );
			const x = C.x + Math.sin( phi ) * R, z = C.y + Math.cos( phi ) * R;
			const obj = panokseon();
			scene.add( obj );
			this.allies.push( { obj, x, z, yaw: Math.atan2( C.x - x, C.y - z ), cd: rand( 2, 5 ), speed: 0 } );

		}

		this.enemies = [];
		this.balls = [];
		this.ballGeo = new THREE.SphereGeometry( 0.38, 10, 8 );
		this.ballMat = new THREE.MeshStandardNodeMaterial( { color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 } );
		this.bulletGeo = new THREE.SphereGeometry( 0.12, 6, 4 );
		this.bulletMat = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 6, 4, 1.5 ) } );
		this.fireArrowMat = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 8, 3, 0.6 ) } );

		// aim ring for the dragon-head cannon
		const ringMat = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 3, 2.2, 0.8 ), transparent: true, opacity: 0.65, depthWrite: false } );
		this.aimRing = new THREE.Mesh( new THREE.RingGeometry( 2.4, 3.0, 32 ), ringMat );
		this.aimRing.rotation.x = - Math.PI / 2;
		scene.add( this.aimRing );

		this.cam = { yawOff: 0, pitch: 0.28, dist: 46, idle: 0 };
		this.mission = - 1;
		this.missionDelay = 0;
		this.stage = '';
		this.rafts = [];
		this.escape = null;
		this.alliesActive = false;
		this.state = 'attract';
		this.stats = { kills: 0, shots: 0, hits: 0, score: 0, time: 0, rescued: 0, lost: 0 };

		// objective marker: a pillar of light with a ring on the water
		const mk = this.marker = new THREE.Group();
		const pillarMat = new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 3.2, 2.3, 0.7 ), transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending } );
		const pillar = new THREE.Mesh( new THREE.CylinderGeometry( 4, 6, 160, 24, 1, true ), pillarMat );
		pillar.position.y = 80;
		const mring = new THREE.Mesh( new THREE.RingGeometry( 14, 16.5, 48 ), new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 3, 2.1, 0.7 ), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending } ) );
		mring.rotation.x = - Math.PI / 2;
		mk.add( pillar, mring );
		mk.userData = { pillar, ring: mring };
		mk.visible = false;
		scene.add( mk );
		this.smokeT = 0;

	}

	start( mode = 'play' ) {

		this.state = mode;
		this.engine.setView( this.scene, this.camera, { bloomStrength: 0.5, bloomThreshold: 0.85 } );
		if ( mode === 'play' ) {

			this.hud.show( true );
			this.hud.showMinimap( true );
			this.hud.setCrosshair( false );
			this.hud.setChapter( '제1장 · 임진왜란 1592 · 한산도 대첩', '견내량의 적을 끌어내라' );
			this.hud.setSkills( [
				{ key: 'SPACE', name: '용두포' },
				{ key: 'Q', name: '좌현<br>일제사격' },
				{ key: 'E', name: '우현<br>일제사격' },
				{ key: 'SHIFT', name: '돌격' },
			] );
			this.hud.setHint( 'W/S 노 젓기 · A/D 방향\nSPACE/좌클릭 용두포 · Q/E 측면 포\nSHIFT 돌격(충파) · 우클릭 드래그 시점 · 휠 줌' );
			this.hud.setBoss( null );
			this.mission = - 1;
			this.missionDelay = 4;
			this.alliesActive = false;
			this.sound.setAmbient( 'sea' );
			this.sound.setDrums( true );
			this.hud.banner( '한산도 대첩', '1592년 음력 7월 8일 · 견내량', 3.5 );
			this.touch.setLayout( '노 · 키', [
				{ label: '용두포', target: 'Space', big: true, skill: 0 },
				{ label: '좌현', target: 'KeyQ', skill: 1 },
				{ label: '우현', target: 'KeyE', skill: 2 },
				{ label: '돌격', target: 'ShiftLeft', skill: 3 },
			] );
			this.touch.show( true );

		} else if ( mode === 'cinema' ) {

			// show fleet for the animated story
			this.hud.show( false );
			this.sound.setAmbient( 'sea' );
			[ 'seki', 'kobaya', 'seki', 'seki', 'kobaya', 'seki', 'seki', 'kobaya', 'seki' ].forEach( ( type, k ) => {

				const T = TYPES[ type ];
				const obj = T.make();
				const x = - 100 + ( k % 5 ) * 50 + rand( - 10, 10 ), z = - 300 - Math.floor( k / 5 ) * 45 + rand( - 10, 10 );
				this.scene.add( obj );
				this.enemies.push( { obj, type, x, z, yaw: 0, speed: T.speed, hp: T.hp, maxHp: T.hp, dims: obj.userData.dims, fireCd: 99, cannonCd: 99, state: 'alive', sinkT: 0, roll: 0, circleDir: k % 2 ? 1 : - 1, boardT: 0 } );

			} );
			const boss = atakebune();
			this.scene.add( boss );
			this.enemies.push( { obj: boss, type: 'boss', x: 0, z: - 420, yaw: 0, speed: TYPES.boss.speed, hp: 999, maxHp: 999, dims: boss.userData.dims, fireCd: 99, cannonCd: 99, state: 'alive', sinkT: 0, roll: 0, circleDir: 1, boardT: 0 } );

		}

	}

	/** Animated story shots (한산도) */
	cinemaShots() {

		const p = this.player;
		const lead = () => this.enemies.find( ( e ) => e.state === 'alive' && e.type !== 'boss' ) || this.enemies[ 0 ];
		return [
			{ dur: 7, text: '견내량. 물길이 좁고 암초가 많은 이곳에 왜 수군의 대선단이 닻을 내리고 있었다.',
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( - 380, 170, 260 ), V( - 220, 120, 120 ), u ) );
					c.lookAt( 0, 0, - 220 );

				} },
			{ dur: 7, text: '이순신은 판옥선 몇 척을 보내 싸우는 척하다 물러나게 하였다. 기세가 오른 왜 수군이 그 뒤를 쫓아 넓은 바다로 나왔다.',
				cam: ( u, c ) => {

					const e = lead();
					c.position.set( e.x + 34 - u * 10, 7 + u * 2, e.z + 46 - u * 20 );
					c.lookAt( e.x - 10, 4, e.z - 30 );

				} },
			{ dur: 7, text: '그러나 남해의 바다에는 전라좌수사 이순신의 조선 수군이 있었다. 판옥선의 높은 갑판에는 천자·지자총통이 줄지어 있었다.',
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( - 240, 15, - 20 ), V( - 70, 11, 25 ), u ) );
					c.lookAt( lerpV( V( - 166, 6, - 156 ), V( 0, 6, - 60 ), u ) );

				} },
			{ dur: 8, text: '음력 7월 8일, 한산도 앞바다. 적을 넓은 바다로 끌어낸 조선 수군이 학이 날개를 펼치듯 에워쌌다 — 학익진(鶴翼陣).',
				onStart: () => {

					this.cineFire = true;

				},
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( 0, 300, 10 ), V( 0, 230, - 70 ), u ) );
					c.lookAt( 0, 0, - 190 );

				} },
			{ dur: 8, text: '그리고 그 선봉에, 쇠못 박힌 등판과 용머리를 두른 돌격선 — 거북선이 있었다.', title: [ '한산도 대첩', '제1장 · 1592 임진왜란' ], titleAt: 0.45,
				cam: ( u, c ) => {

					const fx = Math.sin( p.yaw ), fz = Math.cos( p.yaw );
					const d = 38 - u * 20, side = 12 - u * 5;
					c.position.set( p.x + fx * d + fz * side, 3.5 + u * 1.5, p.z + fz * d - fx * side );
					c.lookAt( p.x + fx * 6, 4, p.z + fz * 6 );

				} },
		];

	}

	dispose() {

		this.sound.setDrums( false );
		this.scene.traverse( ( o ) => {

			if ( o.geometry ) o.geometry.dispose();

		} );

	}

	/* ---------------------------------------------------------------- */

	spawnShip( type, x, z, extra = {} ) {

		const T = TYPES[ type ];
		const obj = T.make();
		this.scene.add( obj );
		const e = {
			obj, type, x, z, yaw: extra.yaw ?? Math.atan2( this.player.x - x, this.player.z - z ), speed: T.speed, hp: T.hp, maxHp: T.hp, dims: obj.userData.dims,
			fireCd: rand( 2, 5 ), cannonCd: rand( 4, 7 ), state: 'alive', sinkT: 0, roll: 0, circleDir: Math.random() < 0.5 ? 1 : - 1, boardT: 0, ...extra,
		};
		this.enemies.push( e );
		return e;

	}

	startMission( i ) {

		this.mission = i;
		const M = MISSIONS[ i ];
		this.hud.banner( M.title, M.sub, 4 );
		this.sound.gong();
		const p = this.player;
		if ( M.id === 'lure' ) {

			// 견내량 앞에 닻을 내린 왜 선단
			this.stage = 'approach';
			const fleet = [ 'seki', 'seki', 'kobaya', 'seki', 'seki', 'kobaya', 'seki', 'seki' ];
			fleet.forEach( ( type, k ) => this.spawnShip( type, - 75 + ( k % 4 ) * 50 + rand( - 6, 6 ), - 390 - Math.floor( k / 4 ) * 40 + rand( - 6, 6 ), { anchored: true, yaw: rand( - 0.4, 0.4 ) } ) );
			this.setMarker( 0, - 410 );

		} else if ( M.id === 'rescue' ) {

			this.stage = 'rescue';
			this.alliesActive = true;
			for ( const [ x, z ] of RAFTS ) {

				const obj = refugeeRaft( 2 + Math.floor( Math.random() * 2 ) );
				obj.scale.setScalar( 1.5 );
				this.scene.add( obj );
				this.rafts.push( { obj, x, z, yaw: rand( 0, 6.28 ), state: 'wait', danger: 0, t: rand( 0, 10 ) } );

			}

			// hunters come in from the far edges
			for ( const [ x, z ] of [ [ - 520, - 330 ], [ 520, - 380 ], [ - 300, - 600 ], [ 280, - 610 ] ] ) this.spawnShip( 'kobaya', x, z, { hunter: true } );
			this.spawnShip( 'seki', - 40, - 600 );
			this.spawnShip( 'seki', 40, - 600 );
			this.setMarker( null );

		} else {

			this.stage = 'fight';
			const b = this.boss = this.spawnShip( 'boss', 0, - 560, { yaw: 0 } );
			b.yaw = Math.atan2( p.x - b.x, p.z - b.z );
			for ( const [ type, dx, dz ] of [ [ 'seki', - 45, 20 ], [ 'seki', 45, 20 ], [ 'seki', 0, 50 ], [ 'kobaya', - 80, 40 ], [ 'kobaya', 80, 40 ] ] ) this.spawnShip( type, b.x + dx, b.z + dz );
			this.setMarker( null );

		}

	}

	setMarker( x, z ) {

		if ( x === null ) {

			this.marker.visible = false; this.markerPos = null; return;

		}

		this.marker.visible = true;
		this.markerPos = { x, z };
		this.marker.position.set( x, 0, z );

	}

	/** objective logic, called every play frame */
	updateMission( dt ) {

		const p = this.player;
		const alive = this.enemies.filter( ( e ) => e.state === 'alive' );
		const M = MISSIONS[ this.mission ];
		if ( this.missionDelay > 0 ) {

			this.missionDelay -= dt;
			if ( this.missionDelay <= 0 ) this.startMission( this.mission + 1 );
			if ( this.mission < 0 ) this.hud.setObjective( '견내량으로 — 적 함대를 찾아라' );
			return;

		}

		if ( ! M ) return;
		const complete = ( title, sub ) => {

			this.hud.banner( title, sub, 3.5 );
			this.sound.fanfare();
			this.setMarker( null );
			if ( this.mission >= MISSIONS.length - 1 ) {

				this.finishT = 2.5;
				this.stage = 'done';

			} else {

				this.missionDelay = 6;
				this.stage = 'done';

			}

		};

		if ( this.stage === 'done' ) {

			if ( this.finishT > 0 && ( this.finishT -= dt ) <= 0 ) this.finish( true );
			return;

		}
		const nearestEnemy = () => alive.reduce( ( m, e ) => Math.min( m, Math.hypot( e.x - p.x, e.z - p.z ) ), Infinity );

		if ( M.id === 'lure' ) {

			if ( this.stage === 'approach' ) {

				const d = nearestEnemy();
				this.hud.setObjective( `적 선단에 다가가 포를 쏘아 도발하라 — ${Math.round( d )}m` );
				if ( d < 140 || this.aggro ) {

					this.aggro = true;
					for ( const e of alive ) e.anchored = false;
					this.stage = 'retreat';
					this.setMarker( LURE_POINT.x, LURE_POINT.z );
					this.hud.banner( '적이 미끼를 물었다!', '뱃머리를 돌려 학익진 안으로 후퇴하라', 3.5 );
					this.sound.drum( true ); this.sound.drum( true, 0.2 );

				}

			} else if ( this.stage === 'retreat' ) {

				const d = Math.hypot( p.x - LURE_POINT.x, p.z - LURE_POINT.z );
				const ne = nearestEnemy();
				let txt = `학익진까지 후퇴하라 — ${Math.round( d )}m`;
				if ( ne > 230 ) txt += ' · 적이 뒤처졌다! 속도를 늦춰 끌어들여라';
				this.hud.setObjective( txt );
				if ( d < 32 && ne < 230 ) {

					this.stage = 'trap';
					this.alliesActive = true;
					for ( const a of this.allies ) a.cd = rand( 0, 0.8 );
					this.setMarker( null );
					this.hud.banner( '학익진(鶴翼陣)!', '판옥선들이 날개를 접어 적을 에워싼다 — 일제히 쏴라!', 4 );
					this.sound.gong();
					this.engine.addShake( 0.4 );

				}

				if ( alive.length === 0 ) complete( '유인 성공', '무모한 돌격이었으나 적 선단이 무너졌다' );

			} else if ( this.stage === 'trap' ) {

				this.hud.setObjective( `포위된 적을 섬멸하라 — 남은 적선 ${alive.length}척` );
				if ( alive.length === 0 ) complete( '유인 성공!', '견내량의 선봉이 한산도 앞바다에 가라앉았다' );

			}

		} else if ( M.id === 'rescue' ) {

			const left = this.rafts.filter( ( r ) => r.state === 'wait' );
			const near = left.reduce( ( m, r ) => Math.min( m, Math.hypot( r.x - p.x, r.z - p.z ) ), Infinity );
			this.hud.setObjective( `피란민 뗏목 구출 ${this.stats.rescued}/${RAFTS.length} · 잃음 ${this.stats.lost}/3${left.length ? ` · 가장 가까운 뗏목 ${Math.round( near )}m` : ''}` );
			if ( this.stats.lost >= 3 ) return this.finish( false, '피란민을 지키지 못했다. 뗏목 세 척이 왜선에 습격당했다.' );
			if ( left.length === 0 ) complete( '백성 구출!', `피란민 ${this.stats.rescued}척을 무사히 거두었다` );

		} else if ( M.id === 'boss' ) {

			const b = this.boss;
			if ( b.state !== 'alive' ) return complete( '적 기함 격침!', '왜 수군의 기세가 꺾였다' );
			const dB = Math.hypot( b.x - p.x, b.z - p.z );
			if ( ! b.flee && b.hp < b.maxHp * 0.55 ) {

				// pick an escape route roughly 350 m away
				b.flee = true;
				this.escape = ESCAPES.reduce( ( best, c ) => Math.abs( Math.hypot( c.x - b.x, c.z - b.z ) - 360 ) < Math.abs( Math.hypot( best.x - b.x, best.z - b.z ) - 360 ) ? c : best );
				this.setMarker( this.escape.x, this.escape.z );
				this.marker.userData.pillar.material.color.setRGB( 4, 0.6, 0.3 );
				this.marker.userData.ring.material.color.setRGB( 4, 0.6, 0.3 );
				this.hud.banner( '기함이 달아난다!', '돌격(SHIFT)으로 따라붙어 탈출 전에 격침하라', 3.5 );
				this.sound.gong();

			}

			if ( b.flee ) {

				const dE = Math.hypot( b.x - this.escape.x, b.z - this.escape.z );
				this.hud.setObjective( `도주하는 기함을 격침하라 — 탈출까지 ${Math.round( dE )}m · 거리 ${Math.round( dB )}m` );
				if ( dE < 28 ) return this.finish( false, '적 기함이 먼바다로 달아났다. 와키자카를 놓쳤다.' );

			} else this.hud.setObjective( `적 기함 아타케부네를 격침하라 — 거리 ${Math.round( dB )}m` );

		}

	}

	updateRafts( dt ) {

		const p = this.player;
		for ( const r of this.rafts ) {

			r.t += dt;
			if ( r.state === 'gone' ) continue;
			if ( r.state === 'sinking' ) {

				r.sinkT += dt;
				r.obj.position.y -= dt * 0.8;
				r.obj.rotation.z += dt * 0.3;
				if ( r.sinkT > 4 ) {

					r.state = 'gone'; this.scene.remove( r.obj );

				}

				continue;

			}

			if ( r.state === 'saved' ) {

				// raft is taken in tow behind the turtle ship, then fades away
				r.sinkT += dt;
				r.obj.scale.setScalar( Math.max( 0.01, 1.5 * ( 1 - r.sinkT / 2 ) ) );
				if ( r.sinkT > 2 ) {

					r.state = 'gone'; this.scene.remove( r.obj );

				}

				continue;

			}

			// drift towards the Joseon line, bob on the waves
			r.z += dt * 0.9;
			r.yaw += dt * 0.05;
			const h = this.ocean.heightAt( r.x, r.z );
			r.obj.position.set( r.x, h - 0.1, r.z );
			r.obj.rotation.set( Math.sin( r.t * 1.3 ) * 0.06, r.yaw, Math.cos( r.t * 1.1 ) * 0.07 );
			for ( const [ k, v ] of r.obj.userData.people.entries() ) {

				// frantic waving
				v.armR.rotation.z = 2.6 + Math.sin( r.t * 9 + k ) * 0.5;
				v.armL.rotation.z = k % 2 ? - 2.4 - Math.sin( r.t * 8 + k ) * 0.5 : - 0.2;

			}

			const cloth = r.obj.userData.cloth;
			cloth.rotation.y = Math.sin( r.t * 3 ) * 0.4;
			// signal smoke so the raft can be spotted from afar
			r.smokeT = ( r.smokeT || 0 ) - dt;
			if ( r.smokeT <= 0 ) {

				r.smokeT = 0.3;
				const fire = r.danger > 0;
				this.fx.smoke.spawn( { pos: new THREE.Vector3( r.x + rand( - 0.5, 0.5 ), h + 2, r.z + rand( - 0.5, 0.5 ) ), vel: new THREE.Vector3( rand( - 0.4, 0.4 ) + 1.2, rand( 4, 6 ), rand( - 0.4, 0.4 ) ), life: 6, size0: 1.2, size1: 7, color0: fire ? [ 0.3, 0.25, 0.22 ] : [ 0.95, 0.94, 0.9 ], color1: fire ? [ 0.5, 0.48, 0.46 ] : [ 0.85, 0.86, 0.88 ], drag: 0.3 } );

			}

			if ( Math.hypot( r.x - p.x, r.z - p.z ) < 20 ) {

				r.state = 'saved'; r.sinkT = 0;
				this.stats.rescued ++;
				this.stats.score += 300;
				this.hud.banner( '백성을 구했다!', `피란민 뗏목 ${this.stats.rescued} / ${RAFTS.length}`, 2 );
				this.sound.drum( true ); this.sound.drum( false, 0.15 );
				continue;

			}

			// enemy boats close by attack the raft
			let threat = false;
			for ( const e of this.enemies ) if ( e.state === 'alive' && Math.hypot( e.x - r.x, e.z - r.z ) < 18 ) threat = true;
			r.danger = threat ? r.danger + dt : Math.max( 0, r.danger - dt * 0.5 );
			if ( threat && Math.random() < dt * 3 ) this.sound.musket( Math.hypot( r.x - p.x, r.z - p.z ) * 0.4 );
			if ( r.danger > 7 ) {

				r.state = 'sinking'; r.sinkT = 0;
				this.stats.lost ++;
				this.fx.explosion( new THREE.Vector3( r.x, 1.5, r.z ), 0.7 );
				this.hud.banner( '뗏목이 습격당했다…', `잃은 뗏목 ${this.stats.lost} / 3`, 2.5 );

			}

		}

	}

	shipPose( s, dims, extraRoll = 0 ) {

		const o = this.ocean;
		const fx = Math.sin( s.yaw ), fz = Math.cos( s.yaw );
		const hl = dims.halfL * 0.7, hw = dims.halfW;
		const hB = o.heightAt( s.x + fx * hl, s.z + fz * hl );
		const hS = o.heightAt( s.x - fx * hl, s.z - fz * hl );
		const hP = o.heightAt( s.x + fz * hw, s.z - fx * hw );
		const hR = o.heightAt( s.x - fz * hw, s.z + fx * hw );
		const y = ( hB + hS + hP + hR ) * 0.25;
		s.obj.position.set( s.x, y - 0.4, s.z );
		s.obj.rotation.set( - Math.atan2( hB - hS, hl * 2 ) * 0.8, s.yaw, Math.atan2( hP - hR, hw * 2 ) * 0.8 + extraRoll, 'YXZ' );
		return y;

	}

	fireBall( pos, vel, owner, dmg, big = true ) {

		const mesh = new THREE.Mesh( big ? this.ballGeo : this.bulletGeo, big ? this.ballMat : ( owner === 'enemyArrow' ? this.fireArrowMat : this.bulletMat ) );
		mesh.position.copy( pos );
		mesh.castShadow = big;
		this.scene.add( mesh );
		this.balls.push( { mesh, pos: mesh.position, vel, owner, dmg, big, life: 6 } );

	}

	/** ballistic velocity to hit target in time t */
	aimVelocity( from, to, t ) {

		return new THREE.Vector3( ( to.x - from.x ) / t, ( to.y - from.y + 0.5 * G * t * t ) / t, ( to.z - from.z ) / t );

	}

	playerFireFront() {

		const p = this.player;
		const mouth = p.obj.userData.dragonMouth.getWorldPosition( new THREE.Vector3() );
		const dir = new THREE.Vector3( Math.sin( p.yaw ), 0, Math.cos( p.yaw ) );
		const v = dir.clone().multiplyScalar( 85 ).add( new THREE.Vector3( 0, 3.6, 0 ) );
		v.x += p.speed * dir.x; v.z += p.speed * dir.z;
		this.fireBall( mouth, v, 'player', 2 );
		this.fx.muzzle( mouth, dir, 1.2 );
		this.sound.cannon( 0 );
		this.engine.addShake( 0.35 );
		this.stats.shots ++;

	}

	playerBroadside( side ) {

		const p = this.player;
		const fwd = new THREE.Vector3( Math.sin( p.yaw ), 0, Math.cos( p.yaw ) );
		const out = new THREE.Vector3( fwd.z, 0, - fwd.x ).multiplyScalar( side ); // side=+1 → port (+x local)
		[ - 7, - 2.5, 2, 6.5 ].forEach( ( lz, i ) => {

			setTimeout( () => {

				if ( this.state !== 'play' ) return;
				const local = new THREE.Vector3( side * 3.9, 2.3, lz );
				const wp = p.obj.localToWorld( local );
				const v = out.clone().multiplyScalar( 78 + rand( - 4, 4 ) ).add( fwd.clone().multiplyScalar( p.speed + rand( - 3, 3 ) ) );
				v.y = 4.2 + rand( - 0.6, 0.8 );
				this.fireBall( wp, v, 'player', 2 );
				this.fx.muzzle( wp, out, 0.9 );
				this.sound.cannon( 2 );
				this.engine.addShake( 0.18 );
				this.stats.shots ++;

			}, i * 110 );

		} );

	}

	damagePlayer( d ) {

		const p = this.player;
		p.hp -= d;
		p.lastHit = 0;
		this.hud.flash();
		this.sound.hurt();
		this.engine.addShake( 0.25 + d * 0.05 );

	}

	damageEnemy( e, d, byPlayer = true ) {

		if ( e.state !== 'alive' ) return;
		if ( e.anchored ) this.aggro = true;
		e.hp -= d;
		if ( byPlayer ) {

			this.stats.hits ++;
			this.hud.hit( e.hp <= 0 );

		}

		if ( e.hp <= 0 ) {

			e.state = 'sinking';
			e.sinkT = 0;
			this.stats.kills ++;
			this.stats.score += TYPES[ e.type ].score;
			this.fx.explosion( e.obj.position.clone().add( new THREE.Vector3( 0, 3, 0 ) ), e.type === 'boss' ? 3 : 1.6 );
			this.sound.explosion( this.player.obj.position.distanceTo( e.obj.position ) * 0.3 );
			if ( e.type === 'boss' ) this.hud.setBoss( null );

		}

	}

	/* ---------------------------------------------------------------- */

	update( dt ) {

		this.t += dt;
		const input = this.input;
		this.ocean.update( dt );
		const p = this.player;

		if ( this.state === 'play' ) {

			this.stats.time += dt;
			// --- player controls
			const ax = input.axis;
			let thr = ax.y;
			if ( input.down( 'KeyW' ) || input.down( 'ArrowUp' ) ) thr += 1;
			if ( input.down( 'KeyS' ) || input.down( 'ArrowDown' ) ) thr -= 1;
			let turn = - ax.x;
			if ( input.down( 'KeyA' ) || input.down( 'ArrowLeft' ) ) turn += 1;
			if ( input.down( 'KeyD' ) || input.down( 'ArrowRight' ) ) turn -= 1;
			thr = clamp( thr, - 1, 1 ); turn = clamp( turn, - 1, 1 );

			if ( ( input.hit( 'ShiftLeft' ) || input.hit( 'ShiftRight' ) ) && p.cdRam <= 0 ) {

				p.boost = 3; p.cdRam = 12;
				this.hud.banner( '돌격!', '용두를 앞세워 적선을 들이받아라', 1.5 );
				this.sound.drum( true ); this.sound.drum( true, 0.15 );

			}

			const maxSpeed = p.boost > 0 ? 17 : 10;
			const target = p.boost > 0 ? maxSpeed : thr > 0.1 ? maxSpeed * thr : thr < - 0.1 ? 3 * thr : p.speed * 0.98;
			p.speed += clamp( target - p.speed, - 4 * dt, ( p.boost > 0 ? 10 : 2.6 ) * dt );
			const turnRate = 0.55 * clamp( Math.abs( p.speed ) / 5 + 0.25, 0.25, 1.2 );
			p.yaw += turn * turnRate * dt * Math.sign( p.speed || 1 );
			p.roll += ( turn * Math.min( 1, Math.abs( p.speed ) / 10 ) * 0.06 - p.roll ) * dt * 2;
			p.x += Math.sin( p.yaw ) * p.speed * dt;
			p.z += Math.cos( p.yaw ) * p.speed * dt;
			p.boost = Math.max( 0, p.boost - dt );

			p.cdFront -= dt; p.cdPort -= dt; p.cdStar -= dt; p.cdRam -= dt;
			if ( ( input.down( 'Space' ) || ( input.mouse.left ) ) && p.cdFront <= 0 ) {

				p.cdFront = 0.75; this.playerFireFront();

			}

			if ( input.hit( 'KeyQ' ) && p.cdPort <= 0 ) {

				p.cdPort = 3.5; this.playerBroadside( 1 );

			}

			if ( input.hit( 'KeyE' ) && p.cdStar <= 0 ) {

				p.cdStar = 3.5; this.playerBroadside( - 1 );

			}

			const cds = [ p.cdFront / 0.75, p.cdPort / 3.5, p.cdStar / 3.5, p.cdRam / 12 ];
			this.hud.updateSkills( cds );
			this.touch.updateCooldowns( cds );

			// regen when out of combat
			p.lastHit += dt;
			if ( p.lastHit > 6 ) p.hp = Math.min( p.maxHp, p.hp + dt * 1.5 );

			this.updateMission( dt );
			this.hud.setHP( p.hp / p.maxHp, '선체', `${Math.ceil( Math.max( 0, p.hp ) )}` );
			this.hud.setScore( `격침 ${this.stats.kills} · 점수 ${this.stats.score}` );

			if ( p.hp <= 0 ) this.finish( false, '거북선이 적의 집중 공격에 쓰러졌다.' );

		} else if ( this.state === 'cinema' ) {

			p.speed = 5;
			p.x += Math.sin( p.yaw ) * p.speed * dt;
			p.z += Math.cos( p.yaw ) * p.speed * dt;

		} else if ( this.state === 'attract' ) {

			p.speed = 4;
			p.yaw += dt * 0.05;
			p.x += Math.sin( p.yaw ) * p.speed * dt;
			p.z += Math.cos( p.yaw ) * p.speed * dt;

		} else if ( this.state === 'ended' ) {

			p.speed *= 0.98;
			p.x += Math.sin( p.yaw ) * p.speed * dt;
			p.z += Math.cos( p.yaw ) * p.speed * dt;

		}

		// world boundary & islands
		this.collideWorld( p, p.obj.userData.dims );
		const py = this.shipPose( p, p.obj.userData.dims, p.roll );
		animateOars( p.obj, this.t, p.speed );
		for ( const f of p.obj.userData.flags ) f.userData.wave( this.t );

		// dragon-head sulfur smoke
		this.smokeT -= dt;
		if ( this.smokeT <= 0 ) {

			this.smokeT = 0.18;
			const m = p.obj.userData.dragonMouth.getWorldPosition( _v );
			this.fx.smoke.spawn( { pos: m.clone(), vel: new THREE.Vector3( rand( - 0.3, 0.3 ), 1.2, rand( - 0.3, 0.3 ) ), life: 2.5, size0: 0.5, size1: 2.4, color0: [ 0.75, 0.73, 0.62 ], drag: 0.8 } );

		}

		// wake
		if ( Math.abs( p.speed ) > 2 && Math.random() < 0.7 ) {

			const back = new THREE.Vector3( - Math.sin( p.yaw ), 0, - Math.cos( p.yaw ) );
			const side = new THREE.Vector3( back.z, 0, - back.x );
			const s = rand( - 1, 1 );
			const pos = new THREE.Vector3( p.x, py + 0.2, p.z ).addScaledVector( back, 13 ).addScaledVector( side, s * 3 );
			this.fx.wake( pos, side.clone().multiplyScalar( s * 1.5 ) );
			if ( Math.random() < 0.5 ) {

				const bow = new THREE.Vector3( p.x, py + 0.3, p.z ).addScaledVector( back, - 13 );
				this.fx.wake( bow, side.clone().multiplyScalar( Math.sign( s ) * 3 ) );

			}

		}

		this.updateAllies( dt );
		this.updateEnemies( dt );
		this.updateRafts( dt );
		if ( this.marker.visible ) {

			const k = 1 + Math.sin( this.t * 3 ) * 0.08;
			this.marker.userData.ring.scale.setScalar( k );
			this.marker.position.y = this.ocean.heightAt( this.marker.position.x, this.marker.position.z ) + 0.3;
			this.marker.userData.pillar.material.opacity = 0.16 + Math.sin( this.t * 2 ) * 0.05;

		}
		this.updateBalls( dt );
		this.fx.update( dt );

		// aim ring: predicted landing of dragon-head cannon
		if ( this.state === 'play' ) {

			const vy = 3.6, y0 = 3.8;
			const tl = ( vy + Math.sqrt( vy * vy + 2 * G * y0 ) ) / G;
			const range = ( 85 + p.speed ) * tl;
			this.aimRing.visible = true;
			this.aimRing.position.set( p.x + Math.sin( p.yaw ) * ( range + 13 ), this.ocean.heightAt( p.x, p.z ) + 0.4, p.z + Math.cos( p.yaw ) * ( range + 13 ) );
			this.aimRing.material.opacity = p.cdFront <= 0 ? 0.7 : 0.25;

		} else this.aimRing.visible = false;

		this.updateCamera( dt );

		// shadow follows the player
		this.sun.position.set( p.x, 0, p.z ).addScaledVector( this.sunDir, 250 );
		this.sun.target.position.set( p.x, 0, p.z );

		if ( this.state === 'play' ) this.drawMinimap();

	}

	collideWorld( s, dims ) {

		const r = Math.hypot( s.x, s.z );
		if ( r > 640 ) {

			s.x *= 640 / r; s.z *= 640 / r;

		}

		for ( const is of ISLANDS ) {

			const dx = s.x - is.x, dz = s.z - is.z;
			const d = Math.hypot( dx, dz ), min = is.r * 1.05 + dims.halfW;
			if ( d < min ) {

				s.x = is.x + dx / d * min; s.z = is.z + dz / d * min;
				if ( s.speed ) s.speed *= 0.95;

			}

		}

	}

	updateCamera( dt ) {

		const p = this.player, c = this.cam, input = this.input, cam = this.camera;
		if ( this.state === 'cinema' ) return;
		if ( this.state === 'attract' || this.state === 'ended' ) {

			const a = this.t * 0.06;
			cam.position.set( p.x + Math.sin( a ) * 70, 18 + Math.sin( this.t * 0.2 ) * 3, p.z + Math.cos( a ) * 70 );
			cam.lookAt( p.x, 5, p.z );
			return;

		}

		if ( input.mouse.right || input.looking ) {

			c.yawOff -= input.mouse.dx * 0.005;
			c.pitch = clamp( c.pitch + input.mouse.dy * 0.003, 0.05, 1.2 );
			c.idle = 0;

		} else {

			c.idle += dt;
			if ( c.idle > 2.5 ) c.yawOff *= Math.exp( - dt * 1.2 );

		}

		c.dist = clamp( c.dist + input.mouse.wheel * 4, 22, 110 );
		const yaw = p.yaw + Math.PI + c.yawOff;
		const target = new THREE.Vector3( p.x, 6, p.z );
		const desired = new THREE.Vector3(
			p.x + Math.sin( yaw ) * Math.cos( c.pitch ) * c.dist,
			6 + Math.sin( c.pitch ) * c.dist,
			p.z + Math.cos( yaw ) * Math.cos( c.pitch ) * c.dist );
		desired.y = Math.max( desired.y, this.ocean.heightAt( desired.x, desired.z ) + 2.5 );
		cam.position.lerp( desired, 1 - Math.exp( - dt * 5 ) );
		cam.lookAt( target.x + Math.sin( p.yaw ) * 12, target.y, target.z + Math.cos( p.yaw ) * 12 );

	}

	updateAllies( dt ) {

		for ( const a of this.allies ) {

			this.shipPose( a, a.obj.userData.dims );
			animateOars( a.obj, this.t + a.x, 1 );
			for ( const f of a.obj.userData.flags ) f.userData.wave( this.t + a.z );
			if ( ! ( this.state === 'play' && this.alliesActive ) && ! ( this.state === 'cinema' && this.cineFire ) ) continue;
			a.cd -= dt;
			if ( a.cd > 0 ) continue;
			// fire at nearest enemy in range
			let best = null, bd = 190;
			for ( const e of this.enemies ) {

				if ( e.state !== 'alive' ) continue;
				const d = Math.hypot( e.x - a.x, e.z - a.z );
				if ( d < bd ) {

					bd = d; best = e;

				}

			}

			a.cd = rand( 3.5, 6 );
			if ( ! best ) continue;
			const from = a.obj.localToWorld( new THREE.Vector3( 0, 3.5, a.obj.userData.dims.halfL * 0.6 ) );
			const tt = bd / 70;
			const lead = new THREE.Vector3( best.x + Math.sin( best.yaw ) * best.speed * tt + rand( - 6, 6 ), 2, best.z + Math.cos( best.yaw ) * best.speed * tt + rand( - 6, 6 ) );
			const v = this.aimVelocity( from, lead, tt );
			this.fireBall( from, v, 'ally', 1 );
			this.fx.muzzle( from, v.clone().normalize(), 0.9 );
			this.sound.cannon( Math.hypot( a.x - this.player.x, a.z - this.player.z ) * 0.5 );

		}

	}

	updateEnemies( dt ) {

		const p = this.player;
		for ( const e of this.enemies ) {

			const T = TYPES[ e.type ];
			if ( e.state === 'sinking' ) {

				e.sinkT += dt;
				e.obj.position.y -= dt * ( 0.6 + e.sinkT * 0.5 );
				e.obj.rotation.x += dt * 0.08;
				e.obj.rotation.z += dt * 0.12 * e.circleDir;
				if ( Math.random() < dt * 14 ) {

					const pos = e.obj.position.clone().add( new THREE.Vector3( rand( - 3, 3 ), 2 + rand( 0, 3 ), rand( - 6, 6 ) ) );
					this.fx.fire.spawn( { pos, vel: new THREE.Vector3( 0, rand( 2, 5 ), 0 ), life: rand( 0.4, 0.9 ), size0: rand( 1, 2.4 ), size1: 0.2, color0: [ 9, 4, 1 ], color1: [ 2, 0.3, 0 ], drag: 1 } );
					this.fx.smoke.spawn( { pos: pos.clone(), vel: new THREE.Vector3( rand( - 1, 1 ), rand( 3, 5 ), rand( - 1, 1 ) ), life: rand( 3, 5 ), size0: 1.5, size1: 6, color0: [ 0.15, 0.14, 0.13 ], color1: [ 0.45, 0.45, 0.46 ], drag: 0.6 } );

				}

				if ( e.sinkT > 9 ) {

					e.state = 'dead';
					this.scene.remove( e.obj );

				}

				continue;

			}

			if ( e.state !== 'alive' ) continue;

			const dx = p.x - e.x, dz = p.z - e.z;
			const dist = Math.hypot( dx, dz );
			// movement target: the turtle ship, a refugee raft (hunters) or the escape point (fleeing flagship)
			let tx = p.x, tz = p.z, direct = false;
			if ( e.hunter ) {

				let bd = 420;
				for ( const r of this.rafts ) {

					if ( r.state !== 'wait' ) continue;
					const d = Math.hypot( r.x - e.x, r.z - e.z );
					if ( d < bd ) {

						bd = d; tx = r.x; tz = r.z; direct = true;

					}

				}

				if ( dist < 40 ) direct = false; // turn on the turtle ship when it closes in

			}

			if ( e.flee && this.escape ) {

				tx = this.escape.x; tz = this.escape.z; direct = true;

			}

			const toP = Math.atan2( tx - e.x, tz - e.z );
			const dT = Math.hypot( tx - e.x, tz - e.z );
			let desired;
			const engage = e.type === 'boss' ? 75 : 45;
			if ( direct ) desired = toP;
			else if ( dT > engage ) desired = toP;
			else desired = toP + e.circleDir * Math.PI * 0.42; // circle to bring guns to bear
			if ( e.anchored ) desired = e.yaw;
			// avoid islands
			for ( const is of ISLANDS ) {

				const ix = is.x - e.x, iz = is.z - e.z;
				const d = Math.hypot( ix, iz );
				if ( d < is.r + 60 ) {

					const away = Math.atan2( - ix, - iz );
					desired += angleDiff( desired, away ) * 0.6 * ( 1 - ( d - is.r ) / 60 );

				}

			}

			e.yaw += clamp( angleDiff( e.yaw, desired ), - 0.45 * dt, 0.45 * dt );
			let sp = this.state === 'play' || this.state === 'cinema' ? T.speed * ( this.state === 'cinema' ? 0.8 : 1 ) : 0;
			if ( e.anchored ) sp = 0;
			else if ( e.flee ) sp = 6.4;
			else if ( e.hunter && direct ) sp *= 0.6;
			e.x += Math.sin( e.yaw ) * sp * dt;
			e.z += Math.cos( e.yaw ) * sp * dt;

			// separation between enemy ships
			for ( const o of this.enemies ) {

				if ( o === e || o.state !== 'alive' ) continue;
				const sx = e.x - o.x, sz = e.z - o.z, d = Math.hypot( sx, sz ) || 1;
				const min = e.dims.halfL * 0.6 + o.dims.halfL * 0.6;
				if ( d < min ) {

					e.x += sx / d * ( min - d ) * 0.5; e.z += sz / d * ( min - d ) * 0.5;

				}

			}

			this.collideWorld( e, e.dims );
			this.shipPose( e, e.dims );
			animateOars( e.obj, this.t * 1.2 + e.x, sp );
			for ( const f of e.obj.userData.flags || [] ) f.userData.wave( this.t + e.z );

			// collision / ramming with the turtle ship
			const pd = p.obj.userData.dims;
			const minD = pd.halfW + e.dims.halfW + 2;
			const local = this.toLocal( e, p.x + Math.sin( p.yaw ) * pd.halfL * 0.9, p.z + Math.cos( p.yaw ) * pd.halfL * 0.9 );
			const bowInside = Math.abs( local.x ) < e.dims.halfW + 1 && Math.abs( local.z ) < e.dims.halfL + 1;
			if ( bowInside && Math.abs( p.speed ) > 3 ) {

				if ( ! e.ramCd || e.ramCd <= 0 ) {

					const dmg = Math.abs( p.speed ) * ( p.boost > 0 ? 0.9 : 0.4 );
					this.damageEnemy( e, dmg, true );
					this.fx.explosion( new THREE.Vector3( p.x + Math.sin( p.yaw ) * pd.halfL, 2, p.z + Math.cos( p.yaw ) * pd.halfL ), 0.6 );
					this.sound.wood( 0 ); this.sound.explosion( 5 );
					this.engine.addShake( 0.8 );
					p.speed *= 0.4;
					e.ramCd = 1;
					this.damagePlayer( 1 );

				}

			}

			e.ramCd = ( e.ramCd || 0 ) - dt;
			if ( dist < minD + pd.halfL * 0.5 ) {

				const push = ( minD + pd.halfL * 0.5 - dist ) * 0.5;
				e.x -= dx / dist * push; e.z -= dz / dist * push;

			}

			// boarding attempt
			if ( dist < 22 && this.state === 'play' && ! e.anchored ) {

				e.boardT += dt;
				if ( e.boardT > 1 ) {

					e.boardT = 0;
					this.damagePlayer( 1.5 );
					this.sound.musket( 10 );

				}

			}

			// musket volleys (조총) & fire arrows
			if ( this.state !== 'play' || e.anchored ) continue;
			e.fireCd -= dt;
			if ( dist < T.range && e.fireCd <= 0 ) {

				e.fireCd = rand( 2.2, 4 ) / ( e.type === 'boss' ? 1.6 : 1 );
				for ( let g = 0; g < T.guns; g ++ ) {

					setTimeout( () => {

						if ( e.state !== 'alive' || this.state !== 'play' ) return;
						const from = e.obj.localToWorld( new THREE.Vector3( rand( - 1, 1 ) * e.dims.halfW, e.dims.height * 0.5, rand( - 0.5, 0.5 ) * e.dims.halfL ) );
						const target = new THREE.Vector3( p.x + rand( - 5, 5 ), 3 + rand( - 1, 2 ), p.z + rand( - 7, 7 ) );
						if ( Math.random() < 0.35 ) {

							// fire arrow (arcing)
							const tt = dist / 45;
							this.fireBall( from, this.aimVelocity( from, target, tt ), 'enemyArrow', 1.5, false );

						} else {

							const v = target.sub( from ).normalize().multiplyScalar( 150 );
							this.fireBall( from, v, 'enemy', 1.2, false );
							this.fx.muzzle( from, v.clone().normalize(), 0.3 );
							this.sound.musket( dist * 0.4 );

						}

					}, g * rand( 80, 260 ) );

				}

			}

			if ( T.cannon ) {

				e.cannonCd -= dt;
				if ( e.cannonCd <= 0 && dist < 160 ) {

					e.cannonCd = rand( 4, 6 );
					const from = e.obj.localToWorld( new THREE.Vector3( 0, 4, e.dims.halfL * 0.85 ) );
					const tt = dist / 70;
					const tgt = new THREE.Vector3( p.x + Math.sin( p.yaw ) * p.speed * tt + rand( - 6, 6 ), 2, p.z + Math.cos( p.yaw ) * p.speed * tt + rand( - 6, 6 ) );
					const v = this.aimVelocity( from, tgt, tt );
					this.fireBall( from, v, 'enemy', 7, true );
					this.fx.muzzle( from, v.clone().normalize(), 1.4 );
					this.sound.cannon( dist * 0.3 );

				}

				this.hud.setBoss( '왜 수군 기함 · 아타케부네', e.hp / e.maxHp );

			}

		}

		this.enemies = this.enemies.filter( ( e ) => e.state !== 'dead' );

	}

	toLocal( s, x, z ) {

		const dx = x - s.x, dz = z - s.z;
		const c = Math.cos( - s.yaw ), sn = Math.sin( - s.yaw );
		return { x: dx * c + dz * sn, z: - dx * sn + dz * c };

	}

	hitsShip( s, pos ) {

		const l = this.toLocal( s, pos.x, pos.z );
		const d = s.dims || s.obj.userData.dims;
		return Math.abs( l.x ) < d.halfW + 0.6 && Math.abs( l.z ) < d.halfL * 0.95 && pos.y < s.obj.position.y + d.height + 1.5 && pos.y > s.obj.position.y - 2;

	}

	updateBalls( dt ) {

		const p = this.player;
		const keep = [];
		for ( const b of this.balls ) {

			b.life -= dt;
			b.vel.y -= G * dt;
			b.pos.addScaledVector( b.vel, dt );
			let dead = b.life <= 0;
			if ( b.big && Math.random() < 0.5 ) this.fx.smoke.spawn( { pos: b.pos.clone(), vel: new THREE.Vector3(), life: 0.7, size0: 0.4, size1: 1.0, color0: [ 0.8, 0.8, 0.8 ], drag: 1 } );
			if ( b.owner === 'enemyArrow' && Math.random() < 0.6 ) this.fx.trail( b.pos, true );

			if ( ! dead ) {

				if ( b.owner === 'player' || b.owner === 'ally' ) {

					for ( const e of this.enemies ) {

						if ( e.state !== 'alive' ) continue;
						if ( this.hitsShip( e, b.pos ) ) {

							this.damageEnemy( e, b.dmg, b.owner === 'player' );
							this.fx.explosion( b.pos.clone(), 0.8 );
							this.sound.wood( Math.hypot( b.pos.x - p.x, b.pos.z - p.z ) * 0.3 );
							this.sound.explosion( Math.hypot( b.pos.x - p.x, b.pos.z - p.z ) * 0.4 );
							dead = true;
							break;

						}

					}

				} else if ( this.state === 'play' && this.hitsShip( p, b.pos ) ) {

					this.damagePlayer( b.dmg );
					if ( b.big ) this.fx.explosion( b.pos.clone(), 0.9 );
					else this.fx.splash.spawn( { pos: b.pos.clone(), vel: new THREE.Vector3( 0, 3, 0 ), life: 0.3, size0: 0.3, color0: [ 0.3, 0.2, 0.1 ], gravity: 10 } );
					this.sound.wood( 2 );
					dead = true;

				}

			}

			if ( ! dead ) {

				const h = this.ocean.heightAt( b.pos.x, b.pos.z );
				if ( b.pos.y < h ) {

					dead = true;
					this.fx.waterSplash( new THREE.Vector3( b.pos.x, h, b.pos.z ), b.big ? 1 : 0.35 );
					if ( b.big ) this.sound.splash( Math.hypot( b.pos.x - p.x, b.pos.z - p.z ) * 0.3 );

				}

			}

			if ( dead ) this.scene.remove( b.mesh );
			else keep.push( b );

		}

		this.balls = keep;

	}

	drawMinimap() {

		const p = this.player;
		const blips = [];
		for ( const a of this.allies ) blips.push( { x: a.x, z: a.z, color: '#5b8fd9', size: 4 } );
		for ( const e of this.enemies ) if ( e.state === 'alive' ) blips.push( { x: e.x, z: e.z, color: e.type === 'boss' ? '#ff3b2f' : '#e0553f', size: e.type === 'boss' ? 7 : 3.5 } );
		for ( const r of this.rafts ) if ( r.state === 'wait' ) blips.push( { x: r.x, z: r.z, color: r.danger > 0 ? '#ffb0a0' : '#ffffff', size: 4, ring: true, edge: true } );
		if ( this.markerPos ) blips.push( { x: this.markerPos.x, z: this.markerPos.z, color: this.escape ? '#ff6a4a' : '#f2c14e', size: 6, ring: true, edge: true } );
		this.hud.drawMinimap( p.x, p.z, p.yaw, 420, blips, ISLANDS );

	}

	finish( win, reason = '' ) {

		if ( this.state !== 'play' ) return;
		this.reason = reason;
		this.setMarker( null );
		this.state = 'ended';
		this.sound.setDrums( false );
		this.touch.show( false );
		this.hud.setBoss( null );
		if ( win ) {

			this.sound.fanfare();
			this.hud.banner( '대승(大勝)', '한산도 앞바다가 조선 수군의 것이 되었다', 4 );

		} else {

			const sunk = this.player.hp <= 0;
			this.hud.banner( sunk ? '귀선 침몰' : '임무 실패', reason, 4 );
			if ( sunk ) {

				this.sound.explosion( 0 );
				this.fx.explosion( this.player.obj.position.clone().add( new THREE.Vector3( 0, 3, 0 ) ), 2 );

			}

		}

		setTimeout( () => this.onEnd( { win, stats: this.stats, reason, mission: this.mission } ), 3800 );

	}

}
