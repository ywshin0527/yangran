import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { attribute, uniform, vec3, sin, cos, mod, positionGeometry, float } from 'three/tsl';
import { FX, fbm, rand, clamp, canvasTexture } from './fx.js';
import { V, lerpV } from './cutscene.js';
import { qingSoldier, qingCavalry, joseonSoldier, hongipo, pavilion, pineGeometry, materials, std, mesh } from './models.js';

const G = 9.8;
const WALL_TOP = 27;
const EYE = WALL_TOP + 1.8;
const wallZ = ( x ) => x * x / 1400;

function groundH( x, z ) {

	const d = z - wallZ( x );
	const n = fbm( x * 0.012, z * 0.012, 4 );
	if ( d > 2.5 ) return 26.4 + n * 1.2 + Math.max( 0, d - 40 ) * 0.06;
	let h = 20 + d * 0.13 + n * 2.5;
	const valley = 1 + fbm( x * 0.004 + 5, z * 0.004, 3 ) * 4;
	h = Math.max( h, valley );
	const side = Math.max( 0, Math.abs( x ) - 200 );
	h += side * side * 0.0016 + side * ( fbm( x * 0.015, z * 0.015, 3 ) * 0.25 );
	if ( z < - 600 ) h += ( - 600 - z ) * 0.18;
	return h;

}

const WAVES = [
	{ title: '첫째 날', sub: '청의 선봉이 성 아래에 이르렀다', inf: 22, ladder: 6, cav: 0, cannons: 0, span: 28 },
	{ title: '포위 20일째', sub: '팔기군의 기병이 성벽에 화살을 퍼붓는다', inf: 26, ladder: 8, cav: 8, cannons: 0, span: 36 },
	{ title: '홍이포 포격', sub: '청군이 홍이포를 끌고 왔다 — 포병을 제압하라', inf: 22, ladder: 8, cav: 10, cannons: 3, span: 40 },
];

const BANNERS = [ 'yellow', 'white', 'red', 'blue' ];

export class SiegeChapter {

	constructor( { engine, input, sound, hud, touch } ) {

		this.engine = engine; this.input = input; this.sound = sound; this.hud = hud; this.touch = touch;
		this.onEnd = () => {};
		this.t = 0;
		const scene = this.scene = new THREE.Scene();
		const camera = this.camera = new THREE.PerspectiveCamera( 70, innerWidth / innerHeight, 0.05, 5000 );
		camera.position.set( 0, EYE, wallZ( 0 ) - 1.6 );
		this.basePos = camera.position.clone();
		this.reload = 0;
		this.draw = 0;
		camera.rotation.order = 'YXZ';
		scene.add( camera );
		this.look = { yaw: 0, pitch: - 0.08 };

		// --- winter dusk sky (1636.12)
		const sunDir = this.sunDir = new THREE.Vector3().setFromSphericalCoords( 1, THREE.MathUtils.degToRad( 90 - 9 ), THREE.MathUtils.degToRad( 70 ) );
		const sky = new SkyMesh();
		sky.scale.setScalar( 4500 );
		sky.turbidity.value = 9;
		sky.rayleigh.value = 2.6;
		sky.mieCoefficient.value = 0.012;
		sky.mieDirectionalG.value = 0.9;
		sky.sunPosition.value.copy( sunDir );
		if ( sky.cloudCoverage ) {

			sky.cloudCoverage.value = 0.7; sky.cloudDensity.value = 0.7;

		}

		scene.add( sky );
		scene.fog = new THREE.FogExp2( 0xb8bcc8, 0.0026 );

		scene.add( new THREE.HemisphereLight( 0xa9bad6, 0xe6e9f2, 1.25 ) );
		const sun = this.sun = new THREE.DirectionalLight( 0xffc89a, 2.6 );
		sun.castShadow = true;
		sun.shadow.mapSize.set( 2048, 2048 );
		const sc = sun.shadow.camera;
		sc.left = - 170; sc.right = 170; sc.top = 220; sc.bottom = - 220; sc.near = 1; sc.far = 900;
		sun.shadow.bias = - 0.0004;
		sun.shadow.normalBias = 0.08;
		sun.target.position.set( 0, 10, - 150 );
		sun.position.copy( sun.target.position ).addScaledVector( sunDir, 400 );
		scene.add( sun, sun.target );

		this.buildTerrain();
		this.buildWall();
		this.buildTrees();
		this.buildSnow();
		this.buildBow();
		this.fx = new FX( scene );

		// allies on the wall
		this.allies = [];
		for ( const x of [ - 52, - 40, - 28, - 16, 16, 28, 40, 54, 68 ] ) {

			const r = joseonSoldier();
			const z = wallZ( x ) - 1.9;
			r.root.position.set( x, WALL_TOP, z );
			r.root.rotation.y = Math.PI + Math.atan( x / 700 );
			r.armL.rotation.x = - 1.4;
			r.armR.rotation.x = - 1.2;
			scene.add( r.root );
			this.allies.push( { rig: r, x, z, cd: rand( 1, 4 ), anim: 0 } );

		}

		this.enemies = [];
		this.cannons = [];
		this.arrows = [];
		this.rockets = [];
		this.stuck = [];
		this.cannonBalls = [];
		this.spawnQueue = [];
		this.wave = - 1;
		this.waveDelay = 0;
		this.fortress = 100;
		this.state = 'attract';
		this.draw = 0;
		this.cdRocket = 0;
		this.stats = { kills: 0, shots: 0, hits: 0, score: 0, time: 0, heads: 0 };
		this.zoom = 0;

		const shaft = new THREE.CylinderGeometry( 0.012, 0.012, 0.95, 4 );
		shaft.rotateX( Math.PI / 2 );
		this.arrowGeo = shaft;
		this.arrowMat = std( 0x8a6a42 );
		this.arrowHeadGeo = new THREE.ConeGeometry( 0.03, 0.09, 4 );
		this.arrowHeadGeo.rotateX( Math.PI / 2 );
		this.fletchGeo = new THREE.BoxGeometry( 0.002, 0.05, 0.16 );
		this.fletchMat = std( 0xe8e2d2 );

	}

	/* ------------------------------------------------------------------ world */

	buildTerrain() {

		const geo = new THREE.PlaneGeometry( 1700, 1700, 240, 240 );
		geo.rotateX( - Math.PI / 2 );
		geo.translate( 0, 0, - 300 );
		const p = geo.attributes.position;
		for ( let i = 0; i < p.count; i ++ ) p.setY( i, groundH( p.getX( i ), p.getZ( i ) ) );
		geo.computeVertexNormals();
		const n = geo.attributes.normal;
		const col = [];
		const c = new THREE.Color();
		for ( let i = 0; i < p.count; i ++ ) {

			const slope = 1 - n.getY( i );
			const v = fbm( p.getX( i ) * 0.05, p.getZ( i ) * 0.05, 2 ) * 0.04;
			if ( slope > 0.42 ) c.setRGB( 0.36 + v, 0.35 + v, 0.36 + v );
			else c.setRGB( 0.92 + v, 0.94 + v, 0.98 + v );
			col.push( c.r, c.g, c.b );

		}

		geo.setAttribute( 'color', new THREE.Float32BufferAttribute( col, 3 ) );
		const m = new THREE.Mesh( geo, new THREE.MeshStandardNodeMaterial( { vertexColors: true, roughness: 0.92 } ) );
		m.receiveShadow = true;
		this.scene.add( m );

		// far mountain ring
		const mMat = std( 0xffffff, { vertexColors: true } );
		for ( let i = 0; i < 26; i ++ ) {

			const a = - Math.PI * 0.95 + ( i / 25 ) * Math.PI * 0.9 - Math.PI * 0.05;
			const r = rand( 1000, 1500 );
			const h = rand( 180, 380 );
			const cg = new THREE.ConeGeometry( rand( 220, 380 ), h, 9, 4 );
			const cp = cg.attributes.position;
			const cc = [];
			for ( let k = 0; k < cp.count; k ++ ) {

				const y = cp.getY( k );
				cp.setX( k, cp.getX( k ) * ( 1 + rand( - 0.15, 0.15 ) ) );
				cp.setZ( k, cp.getZ( k ) * ( 1 + rand( - 0.15, 0.15 ) ) );
				const snow = y > h * 0.05;
				cc.push( snow ? 0.9 : 0.35, snow ? 0.92 : 0.36, snow ? 0.97 : 0.38 );

			}

			cg.setAttribute( 'color', new THREE.Float32BufferAttribute( cc, 3 ) );
			cg.computeVertexNormals();
			const mm = new THREE.Mesh( cg, mMat );
			mm.position.set( Math.sin( a ) * r, h / 2 - 30, Math.cos( a ) * r - 200 );
			this.scene.add( mm );

		}

	}

	buildWall() {

		const stoneTex = canvasTexture( 256, 256, ( g, w, h ) => {

			g.fillStyle = '#6f6b64'; g.fillRect( 0, 0, w, h );
			let y = 0;
			while ( y < h ) {

				const rh = 18 + Math.random() * 18;
				let x = - Math.random() * 30;
				while ( x < w ) {

					const rw = 30 + Math.random() * 40;
					const l = 95 + Math.random() * 40;
					g.fillStyle = `rgb(${l},${l - 4},${l - 10})`;
					g.fillRect( x + 2, y + 2, rw - 4, rh - 4 );
					g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect( x + 2, y + 2, rw - 4, 3 );
					x += rw;

				}

				y += rh;

			}

		}, { repeat: [ 1, 3 ] } );
		const stone = std( 0xffffff, { map: stoneTex, flatShading: false, roughness: 0.95 } );
		const capTex = canvasTexture( 64, 64, ( g ) => {

			g.fillStyle = '#c8ccd4'; g.fillRect( 0, 0, 64, 64 );
			g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect( 0, 30, 64, 4 );

		} );
		const snowCap = std( 0xffffff, { map: capTex } );

		const segLen = 4;
		const segs = [];
		for ( let x = - 150; x <= 150; x += segLen ) segs.push( x );
		const wallGeo = new THREE.BoxGeometry( segLen + 0.15, 18, 5 );
		wallGeo.translate( 0, - 9, 0 );
		const walls = new THREE.InstancedMesh( wallGeo, stone, segs.length );
		const merlonGeo = new THREE.BoxGeometry( 1.45, 0.85, 0.75 );
		const merlons = new THREE.InstancedMesh( merlonGeo, stone, segs.length * 2 );
		const capGeo = new THREE.BoxGeometry( 1.6, 0.14, 0.95 );
		const caps = new THREE.InstancedMesh( capGeo, snowCap, segs.length * 2 );
		const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3( 1, 1, 1 );
		let mi = 0;
		segs.forEach( ( x, i ) => {

			const z = wallZ( x );
			const ang = Math.atan( 2 * x / 1400 );
			q.setFromAxisAngle( new THREE.Vector3( 0, 1, 0 ), - ang );
			m4.compose( new THREE.Vector3( x, WALL_TOP, z - 1.0 ), q, s1 );
			walls.setMatrixAt( i, m4 );
			for ( const off of [ - 1, 1 ] ) {

				const mx = x + off * 1.0;
				const mz = wallZ( mx ) - 3.1;
				m4.compose( new THREE.Vector3( mx, WALL_TOP + 0.425, mz ), q, s1 );
				merlons.setMatrixAt( mi, m4 );
				m4.compose( new THREE.Vector3( mx, WALL_TOP + 0.9, mz ), q, s1 );
				caps.setMatrixAt( mi, m4 );
				mi ++;

			}

		} );
		for ( const im of [ walls, merlons, caps ] ) {

			im.castShadow = true; im.receiveShadow = true;
			this.scene.add( im );

		}

		// gate tower (지화문 문루) and command post (서장대)
		const gate = pavilion( 9, 5, 3.2, 2.6, { cols: 4 } );
		gate.position.set( 52, WALL_TOP, wallZ( 52 ) - 0.5 );
		gate.rotation.y = - Math.atan( 2 * 52 / 1400 );
		this.scene.add( gate );
		const gateArch = mesh( new THREE.BoxGeometry( 5, 6, 0.4 ), materials.black, 52, 22.5, wallZ( 52 ) - 3.55, this.scene, false );
		gateArch.rotation.y = gate.rotation.y;
		const doorTex = canvasTexture( 128, 128, ( g ) => {

			g.fillStyle = '#5a2a1a'; g.fillRect( 0, 0, 128, 128 );
			g.fillStyle = '#c99a2e';
			for ( let y = 12; y < 128; y += 22 ) for ( let x = 12; x < 128; x += 22 ) {

				g.beginPath(); g.arc( x, y, 3, 0, Math.PI * 2 ); g.fill();

			}

			g.fillStyle = '#2a120a'; g.fillRect( 62, 0, 4, 128 );

		} );
		const door = mesh( new THREE.BoxGeometry( 4.2, 5.2, 0.3 ), std( 0xffffff, { map: doorTex } ), 52, 22.3, wallZ( 52 ) - 3.75, this.scene );
		door.rotation.y = gate.rotation.y;

		const post = pavilion( 6, 6, 2.8, 2.6, { cols: 3 } );
		post.position.set( - 78, WALL_TOP, wallZ( - 78 ) + 1 );
		post.rotation.y = Math.atan( 2 * 78 / 1400 );
		this.scene.add( post );

		// flags along the wall
		this.flags = [];
		const flagCols = [ '#a3251c', '#1f3d73', '#e2b13c', '#2f6b4f', '#f2eee3' ];
		for ( let i = 0; i < 12; i ++ ) {

			const x = - 110 + i * 20 + 6 + ( i === 5 ? - 8 : 0 );
			const z = wallZ( x ) + 0.6;
			mesh( new THREE.CylinderGeometry( 0.05, 0.05, 5, 5 ), materials.darkWood, x, WALL_TOP + 2.5, z, this.scene );
			const fm = std( flagCols[ i % flagCols.length ], { side: THREE.DoubleSide } );
			const geo = new THREE.PlaneGeometry( 1.8, 1.2, 6, 2 );
			geo.translate( 0.9, 0, 0 );
			const f = new THREE.Mesh( geo, fm );
			f.position.set( x, WALL_TOP + 4.4, z );
			f.userData.base = geo.attributes.position.array.slice();
			this.scene.add( f );
			this.flags.push( f );

		}

		// 화차 (hwacha rocket cart) next to the player
		const hw = new THREE.Group();
		mesh( new THREE.BoxGeometry( 1.2, 0.2, 2 ), materials.wood, 0, 0.6, 0, hw );
		for ( const x of [ - 0.65, 0.65 ] ) {

			const w = mesh( new THREE.CylinderGeometry( 0.45, 0.45, 0.1, 12 ), materials.darkWood, x, 0.45, - 0.3, hw );
			w.rotation.z = Math.PI / 2;

		}

		const boxTex = canvasTexture( 128, 128, ( g ) => {

			g.fillStyle = '#6b4a2e'; g.fillRect( 0, 0, 128, 128 );
			g.fillStyle = '#120a05';
			for ( let y = 0; y < 10; y ++ ) for ( let x = 0; x < 10; x ++ ) {

				g.beginPath(); g.arc( 8 + x * 12.4, 8 + y * 12.4, 4, 0, Math.PI * 2 ); g.fill();

			}

		} );
		const launcher = mesh( new THREE.BoxGeometry( 1.1, 1.0, 1.2 ), [ materials.wood, materials.wood, materials.wood, materials.wood, std( 0xffffff, { map: boxTex } ), materials.wood ], 0, 1.3, 0.1, hw );
		launcher.rotation.x = 0.55;
		hw.position.set( 3.6, WALL_TOP, wallZ( 3.6 ) - 1.3 );
		hw.rotation.y = Math.PI;
		this.scene.add( hw );
		this.hwacha = hw;

	}

	buildTrees() {

		const geo = pineGeometry();
		const matT = new THREE.MeshStandardNodeMaterial( { vertexColors: true, roughness: 0.9, flatShading: true } );
		const N = 650;
		const trees = new THREE.InstancedMesh( geo, matT, N );
		const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
		let n = 0, guard = 0;
		while ( n < N && guard ++ < 20000 ) {

			const x = rand( - 820, 820 ), z = rand( - 1100, 500 );
			const d = z - wallZ( x );
			if ( d > - 6 && d < 12 ) continue; // keep clear around the wall
			if ( Math.abs( x ) < 150 && z < - 10 && z > - 470 && Math.random() < 0.94 ) continue; // battlefield mostly clear
			const s = rand( 0.8, 1.9 );
			q.setFromAxisAngle( new THREE.Vector3( 0, 1, 0 ), rand( 0, 6.28 ) );
			m4.compose( new THREE.Vector3( x, groundH( x, z ) - 0.3, z ), q, new THREE.Vector3( s, s * rand( 0.9, 1.3 ), s ) );
			trees.setMatrixAt( n ++, m4 );

		}

		trees.count = n;
		trees.castShadow = true;
		trees.receiveShadow = true;
		this.scene.add( trees );

	}

	buildSnow() {

		// thousands of flakes in one draw; motion entirely on the GPU (TSL)
		const N = 7000, B = 70;
		const base = new THREE.OctahedronGeometry( 0.045, 0 ).toNonIndexed();
		const bp = base.attributes.position.array;
		const vpf = bp.length / 3;
		const pos = new Float32Array( N * vpf * 3 ), cen = new Float32Array( N * vpf * 3 );
		for ( let i = 0; i < N; i ++ ) {

			const cx = Math.random() * B, cy = Math.random() * B, cz = Math.random() * B;
			const s = rand( 0.6, 1.6 );
			for ( let k = 0; k < vpf; k ++ ) {

				const o = ( i * vpf + k ) * 3;
				pos[ o ] = cx + bp[ k * 3 ] * s; pos[ o + 1 ] = cy + bp[ k * 3 + 1 ] * s; pos[ o + 2 ] = cz + bp[ k * 3 + 2 ] * s;
				cen[ o ] = cx; cen[ o + 1 ] = cy; cen[ o + 2 ] = cz;

			}

		}

		const geo = new THREE.BufferGeometry();
		geo.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
		geo.setAttribute( 'center', new THREE.BufferAttribute( cen, 3 ) );
		this.uSnowTime = uniform( 0 );
		this.uSnowCam = uniform( new THREE.Vector3() );
		const c = attribute( 'center', 'vec3' );
		const t = this.uSnowTime;
		const drift = vec3(
			sin( t.mul( 0.7 ).add( c.y.mul( 1.3 ) ) ).mul( 0.9 ).add( t.mul( 1.6 ) ),
			t.mul( float( - 1.4 ).sub( c.x.mul( 0.01 ) ) ),
			cos( t.mul( 0.5 ).add( c.x ) ).mul( 0.7 ).add( t.mul( 0.4 ) ) );
		const wrapped = mod( c.add( drift ).sub( this.uSnowCam ).add( B / 2 ), B ).sub( B / 2 ).add( this.uSnowCam );
		const mat = new THREE.MeshBasicNodeMaterial( { color: 0xf4f7ff } );
		mat.positionNode = wrapped.add( positionGeometry.sub( c ) );
		const snow = new THREE.Mesh( geo, mat );
		snow.frustumCulled = false;
		this.scene.add( snow );

	}

	buildBow() {

		// 각궁 (Korean composite recurve bow) view model
		const g = new THREE.Group();
		const pts = [
			[ - 0.66, - 0.0 ], [ - 0.6, - 0.06 ], [ - 0.5, - 0.04 ], [ - 0.36, - 0.1 ], [ - 0.18, - 0.15 ], [ 0, - 0.17 ],
			[ 0.18, - 0.15 ], [ 0.36, - 0.1 ], [ 0.5, - 0.04 ], [ 0.6, - 0.06 ], [ 0.66, - 0.0 ],
		].map( ( [ y, z ] ) => new THREE.Vector3( 0, y, z ) );
		const curve = new THREE.CatmullRomCurve3( pts );
		const bowMat = std( 0x2a1a10, { roughness: 0.5, flatShading: false } );
		mesh( new THREE.TubeGeometry( curve, 40, 0.016, 6 ), bowMat, 0, 0, 0, g, false );
		// birch-bark wrapped grip + horn tips
		mesh( new THREE.CylinderGeometry( 0.024, 0.024, 0.14, 8 ), std( 0xb8a27a ), 0, 0, - 0.17, g, false );
		for ( const y of [ - 0.63, 0.63 ] ) mesh( new THREE.SphereGeometry( 0.018, 6, 4 ), materials.gold, 0, y, - 0.03, g, false );
		const strGeo = new THREE.BufferGeometry().setFromPoints( [ new THREE.Vector3( 0, 0.6, - 0.06 ), new THREE.Vector3( 0, 0, - 0.06 ), new THREE.Vector3( 0, - 0.6, - 0.06 ) ] );
		this.bowString = new THREE.Line( strGeo, new THREE.LineBasicNodeMaterial( { color: 0xe8dcc0 } ) );
		g.add( this.bowString );
		// nocked arrow
		const arrow = new THREE.Group();
		const sh = mesh( new THREE.CylinderGeometry( 0.008, 0.008, 0.9, 5 ), std( 0x9a7a4c ), 0, 0, 0, arrow, false );
		sh.rotation.x = Math.PI / 2;
		mesh( new THREE.ConeGeometry( 0.018, 0.07, 4 ), materials.iron, 0, 0, - 0.48, arrow, false ).rotation.x = - Math.PI / 2;
		for ( const r of [ 0, 2.1, 4.2 ] ) {

			const f = mesh( new THREE.BoxGeometry( 0.002, 0.03, 0.12 ), std( 0xe8e2d2 ), 0, 0, 0.38, arrow, false );
			f.rotation.z = r;
			f.position.x = Math.sin( r ) * 0.015; f.position.y = Math.cos( r ) * 0.015;

		}

		g.add( arrow );
		this.bowArrow = arrow;
		g.scale.setScalar( 0.55 );
		this.camera.add( g );
		this.bow = g;
		this.updateBow( 0 );

	}

	updateBow( draw ) {

		const p = this.bowString.geometry.attributes.position;
		const nockZ = - 0.06 + draw * 0.5;
		p.setXYZ( 1, 0, 0, nockZ );
		p.needsUpdate = true;
		this.bowArrow.position.set( 0.012, 0, nockZ - 0.45 );
		this.bowArrow.visible = this.reload <= 0;

	}

	/* ------------------------------------------------------------------ flow */

	start( mode = 'play' ) {

		this.state = mode;
		this.engine.setView( this.scene, this.camera, { bloomStrength: 0.6, bloomThreshold: 0.8, vignette: 0.65 } );
		this.reload = 0;
		if ( mode === 'play' ) {

			this.hud.show( true );
			this.hud.showMinimap( false );
			this.hud.setCrosshair( true, 0 );
			this.hud.setChapter( '제2장 · 병자호란 1636 · 남한산성', '성벽을 지켜라' );
			this.hud.setSkills( [
				{ key: '좌클릭', name: '각궁<br>(당겨 쏘기)' },
				{ key: 'F', name: '신기전<br>화차' },
			] );
			this.hud.setHint( '마우스 시점 (클릭하면 커서 고정)\n좌클릭 길게 당겨 쏘기 · 우클릭 조준\nF 신기전 일제 발사 · ESC 커서 해제' );
			this.hud.setBoss( null );
			this.waveDelay = 3;
			this.sound.setAmbient( 'wind' );
			this.sound.setDrums( true );
			this.hud.banner( '남한산성', '1636년 12월 · 혹한 속의 농성', 3.5 );
			this.touch.setLayout( '조준', [
				{ label: '활', target: 'mouse:left', big: true, skill: 0 },
				{ label: '신기전', target: 'KeyF', skill: 1 },
				{ label: '확대', target: 'mouse:right' },
			] );
			this.touch.show( true );

		} else if ( mode === 'cinema' ) {

			this.hud.show( false );
			this.sound.setAmbient( 'wind' );
			for ( let k = 0; k < 34; k ++ ) {

				this.spawnEnemy( k < 8 ? 'cav' : k < 14 ? 'ladder' : 'inf' );
				const e = this.enemies[ this.enemies.length - 1 ];
				e.x = rand( - 90, 90 ); e.z = rand( - 330, - 230 ) - ( e.type === 'cav' ? 40 : 0 );
				e.tx = e.x * 0.6;

			}

		}

	}

	/** Animated story shots (남한산성 prologue) */
	cinemaShots() {

		const lead = () => this.enemies.find( ( e ) => e.state === 'march' && e.type === 'cav' ) || this.enemies.find( ( e ) => e.state !== 'dead' ) || { x: 0, y: 10, z: - 200 };
		return [
			{ dur: 7, text: '임진왜란이 끝나고 40여 년. 만주에서 일어난 후금은 국호를 청(淸)으로 고치고, 조선에 군신(君臣)의 예를 요구하였다.',
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( 260, 110, - 620 ), V( 90, 80, - 520 ), u ) );
					c.lookAt( 0, 15, - 260 );

				} },
			{ dur: 7.5, text: '1636년 12월, 청 태종 홍타이지가 대군을 이끌고 얼어붙은 압록강을 건넜다. 팔기군의 깃발이 눈 덮인 산하를 뒤덮었다.',
				cam: ( u, c ) => {

					const e = lead();
					c.position.set( e.x + 9 - u * 4, e.y + 2.6, e.z + 14 - u * 3 );
					c.lookAt( e.x - 3, e.y + 1.8, e.z - 6 );

				} },
			{ dur: 7, text: '강화도로 향하던 인조는 길이 막혀 남한산성으로 들어갔다. 성 안의 군사는 1만 3천여 명, 식량은 50일 치뿐이었다.',
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( 78, 16, - 42 ), V( 66, 36, - 30 ), u ) );
					c.lookAt( 52, 26 + u * 3, 0 );

				} },
			{ dur: 8, text: '혹한 속의 농성이 시작되었다. 성첩의 궁수들이 활시위를 당긴다.', title: [ '남한산성', '제2장 · 1636 병자호란' ], titleAt: 0.4,
				onStart: () => {

					this.cineAllies = true;

				},
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( - 34, WALL_TOP + 3.2, 5 ), V( - 12, WALL_TOP + 2.2, 2 ), u ) );
					c.lookAt( lerpV( V( - 20, 18, - 120 ), V( 0, 14, - 160 ), u ) );

				} },
		];

	}

	/** switch the finished battle into the epilogue cutscene */
	beginEnding() {

		this.state = 'cinema';
		this.cineAllies = false;
		this.hud.show( false );
		this.touch.show( false );
		this.sound.setAmbient( 'wind' );
		return [
			{ dur: 8.5, text: '그대는 성벽을 지켜냈다. 그러나 실제 역사에서 남한산성의 싸움은 칼이 아닌 굶주림과 추위로 끝이 났다.',
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( 0, EYE, - 1.6 ), V( 10, 55, 70 ), u ) );
					c.lookAt( lerpV( V( 0, EYE - 2, - 60 ), V( 0, 22, - 40 ), u ) );

				} },
			{ dur: 9, text: '47일의 농성 끝에 강화도마저 함락되자, 1637년 1월 30일 인조는 성문을 나와 삼전도에서 청 태종에게 항복하였다 — 삼전도의 굴욕.',
				cam: ( u, c ) => {

					const a = - 0.8 + u * 1.2;
					c.position.set( Math.sin( a ) * 170, 95 - u * 15, Math.cos( a ) * 170 - 40 );
					c.lookAt( 0, 24, - 20 );

				} },
			{ dur: 9, text: '임진왜란과 병자호란, 두 번의 큰 전란은 끝났다. 그러나 바다와 성벽에서 끝까지 싸운 이름 없는 이들의 이야기는 지금도 전해진다.', title: [ '兩亂', '양란 · 1592 — 1637' ], titleAt: 0.4,
				cam: ( u, c ) => {

					c.position.copy( lerpV( V( 80, 34, - 30 ), V( 64, 31, - 15 ), u ) );
					c.lookAt( 52, 29, 0 );

				} },
		];

	}

	dispose() {

		this.sound.setDrums( false );
		this.input.exitLock();
		this.scene.traverse( ( o ) => {

			if ( o.geometry ) o.geometry.dispose();

		} );

	}

	spawnWave( i ) {

		const w = WAVES[ i ];
		this.hud.banner( w.title, w.sub, 3.5 );
		this.sound.gong();
		const list = [];
		for ( let k = 0; k < w.inf; k ++ ) list.push( k < w.ladder ? 'ladder' : 'inf' );
		for ( let k = 0; k < w.cav; k ++ ) list.push( 'cav' );
		list.sort( () => Math.random() - 0.5 );
		list.forEach( ( type, k ) => this.spawnQueue.push( { type, at: this.t + ( k / list.length ) * w.span + rand( 0, 2 ) } ) );
		for ( let c = 0; c < w.cannons; c ++ ) this.spawnCannon( - 80 + c * 80 );

	}

	spawnEnemy( type ) {

		const banner = BANNERS[ Math.floor( Math.random() * 4 ) ];
		const x = rand( - 130, 130 );
		const z = rand( - 320, - 290 );
		let e;
		if ( type === 'cav' ) {

			const r = qingCavalry( banner );
			e = { type, rig: r, root: r.root, hp: 3, speed: rand( 9, 12 ), radius: 0.9, height: 2.8, holdD: - rand( 55, 85 ), dir: Math.random() < 0.5 ? 1 : - 1, fireCd: rand( 2, 4 ) };

		} else {

			const r = qingSoldier( banner, type === 'ladder' ? 'ladder' : ( Math.random() < 0.3 ? 'bow' : 'spear' ) );
			e = { type, rig: r, root: r.root, hp: 2, speed: rand( 4.2, 5.4 ) * ( type === 'ladder' ? 0.85 : 1 ), radius: 0.45, height: 1.9 };

		}

		Object.assign( e, { x, z, y: groundH( x, z ), tx: x * 0.55 + rand( - 15, 15 ), state: 'march', t: rand( 0, 10 ), climb: 0, atkT: 0, deadT: 0 } );
		e.root.position.set( e.x, e.y, e.z );
		this.scene.add( e.root );
		this.enemies.push( e );

	}

	spawnCannon( x ) {

		const z = - 260 + rand( - 10, 10 );
		const obj = hongipo();
		obj.position.set( x, groundH( x, z ), z );
		obj.scale.setScalar( 1.5 );
		this.scene.add( obj );
		const c = { obj, x, z, cd: rand( 6, 9 ), crew: [], alive: true };
		for ( let k = 0; k < 3; k ++ ) {

			const r = qingSoldier( BANNERS[ k % 4 ], 'spear' );
			const ex = x + ( k - 1 ) * 2.2, ez = z - 2.5 - Math.random();
			const e = { type: 'crew', rig: r, root: r.root, hp: 2, speed: 0, radius: 0.45, height: 1.9, x: ex, z: ez, y: groundH( ex, ez ), state: 'crew', t: rand( 0, 5 ), cannon: c, deadT: 0 };
			r.root.position.set( ex, e.y, ez );
			this.scene.add( r.root );
			this.enemies.push( e );
			c.crew.push( e );

		}

		this.cannons.push( c );

	}

	/* ------------------------------------------------------------------ combat */

	makeArrowMesh() {

		const g = new THREE.Group();
		g.add( new THREE.Mesh( this.arrowGeo, this.arrowMat ) );
		const head = new THREE.Mesh( this.arrowHeadGeo, materials.iron );
		head.position.z = 0.5;
		g.add( head );
		const f = new THREE.Mesh( this.fletchGeo, this.fletchMat );
		f.position.z = - 0.4;
		g.add( f );
		return g;

	}

	shootArrow( from, vel, owner, dmg ) {

		const m = this.makeArrowMesh();
		m.position.copy( from );
		this.scene.add( m );
		this.arrows.push( { mesh: m, pos: m.position, vel, owner, dmg, life: 9 } );

	}

	aimVelocity( from, to, t ) {

		return new THREE.Vector3( ( to.x - from.x ) / t, ( to.y - from.y + 0.5 * G * t * t ) / t, ( to.z - from.z ) / t );

	}

	viewDir() {

		return new THREE.Vector3( 0, 0, - 1 ).applyQuaternion( this.camera.quaternion );

	}

	terrainHit( origin, dir, max = 900 ) {

		const p = origin.clone();
		for ( let d = 0; d < max; d += 2 ) {

			p.copy( origin ).addScaledVector( dir, d );
			if ( p.y < groundH( p.x, p.z ) ) return p;

		}

		return null;

	}

	fireRockets() {

		const dir = this.viewDir();
		let target = this.terrainHit( this.camera.position, dir );
		if ( ! target || target.z > wallZ( target.x ) - 15 ) {

			const flat = new THREE.Vector3( dir.x, 0, dir.z ).normalize();
			target = this.camera.position.clone().addScaledVector( flat, 220 );
			target.y = groundH( target.x, target.z );

		}

		const from = this.hwacha.position.clone().add( new THREE.Vector3( 0, 1.6, - 0.6 ) );
		this.sound.drum( true );
		for ( let i = 0; i < 18; i ++ ) {

			setTimeout( () => {

				if ( this.state !== 'play' ) return;
				const a = Math.random() * Math.PI * 2, r = Math.sqrt( Math.random() ) * 11;
				const tgt = target.clone().add( new THREE.Vector3( Math.cos( a ) * r, 0, Math.sin( a ) * r ) );
				tgt.y = groundH( tgt.x, tgt.z );
				const dist = from.distanceTo( tgt );
				const tt = 1.6 + dist / 260;
				const start = from.clone().add( new THREE.Vector3( rand( - 0.4, 0.4 ), rand( - 0.3, 0.3 ), 0 ) );
				const vel = this.aimVelocity( start, tgt, tt );
				const m = new THREE.Mesh( this.arrowGeo, new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 6, 2.4, 0.5 ) } ) );
				m.scale.set( 2.5, 2.5, 1.4 );
				m.position.copy( start );
				this.scene.add( m );
				this.rockets.push( { mesh: m, pos: m.position, vel, life: tt + 1 } );
				if ( i % 3 === 0 ) {

					this.fx.muzzle( start, vel.clone().normalize(), 0.12 );
					this.sound.rocket();

				}

			}, i * 70 );

		}

	}

	damageFortress( d ) {

		this.fortress = Math.max( 0, this.fortress - d );

	}

	killEnemy( e, byPlayer, head = false ) {

		if ( e.state === 'dead' ) return;
		e.state = 'dead';
		e.deadT = 0;
		e.fallDir = Math.random() < 0.5 ? 1 : - 1;
		if ( byPlayer ) {

			this.stats.kills ++;
			this.stats.score += ( e.type === 'cav' ? 150 : e.type === 'crew' ? 200 : 100 ) * ( head ? 2 : 1 );
			if ( head ) this.stats.heads ++;

		}

		if ( e.rig.ladder && e.climb > 0 ) e.fallFromLadder = true;
		if ( e.cannon ) {

			const c = e.cannon;
			if ( c.alive && c.crew.every( ( m ) => m.state === 'dead' ) ) {

				c.alive = false;
				this.hud.banner( '홍이포 무력화!', '포병을 모두 제압했다', 2.5 );
				this.fx.explosion( c.obj.position.clone().add( new THREE.Vector3( 0, 1.5, 0 ) ), 1.4 );
				this.sound.explosion( 60 );

			}

		}

	}

	hitEnemy( e, dmg, pos, owner ) {

		const head = pos.y - e.y > e.height - 0.38 && e.type !== 'cav';
		e.hp -= dmg * ( head ? 2 : 1 );
		this.fx.blood( pos );
		if ( owner === 'player' ) {

			this.stats.hits ++;
			this.hud.hit( e.hp <= 0 );
			if ( head && e.hp <= 0 ) this.hud.banner( '', '명중 — 일발필중', 0.8 );

		}

		if ( e.hp <= 0 ) this.killEnemy( e, owner === 'player', head );

	}

	/* ------------------------------------------------------------------ update */

	update( dt ) {

		this.t += dt;
		const input = this.input;
		const cam = this.camera;
		this.uSnowTime.value = this.t;
		this.uSnowCam.value.copy( cam.position );

		if ( this.state === 'play' ) {

			this.stats.time += dt;
			// look
			const sens = 0.0022 * ( 1 - this.zoom * 0.55 );
			this.look.yaw -= input.mouse.dx * sens;
			this.look.pitch -= input.mouse.dy * sens;
			const ax = input.axis;
			this.look.yaw -= ax.x * dt * 1.4 * ( 1 - this.zoom * 0.6 );
			this.look.pitch += ax.y * dt * 0.9 * ( 1 - this.zoom * 0.6 );
			if ( input.down( 'ArrowLeft' ) || input.down( 'KeyA' ) ) this.look.yaw += dt * 1.2;
			if ( input.down( 'ArrowRight' ) || input.down( 'KeyD' ) ) this.look.yaw -= dt * 1.2;
			if ( input.down( 'ArrowUp' ) || input.down( 'KeyW' ) ) this.look.pitch += dt * 0.8;
			if ( input.down( 'ArrowDown' ) || input.down( 'KeyS' ) ) this.look.pitch -= dt * 0.8;
			this.look.yaw = clamp( this.look.yaw, - 1.45, 1.45 );
			this.look.pitch = clamp( this.look.pitch, - 1.0, 0.6 );
			if ( input.mouse.leftPressed ) input.requestLock();

			// zoom (우클릭)
			this.zoom += ( ( input.mouse.right ? 1 : 0 ) - this.zoom ) * Math.min( 1, dt * 10 );
			cam.fov = 70 - this.zoom * 38;
			cam.updateProjectionMatrix();

			// bow
			this.reload -= dt;
			if ( input.mouse.left && this.reload <= 0 ) {

				if ( this.draw === 0 ) this.sound.bowDraw();
				this.draw = Math.min( 1, this.draw + dt / 0.75 );

			}

			if ( input.mouse.leftReleased && this.draw > 0 ) {

				if ( this.draw > 0.15 ) {

					const power = this.draw;
					const dir = this.viewDir();
					const from = cam.position.clone().addScaledVector( dir, 0.8 ).add( new THREE.Vector3( 0, - 0.08, 0 ) );
					// 편전/장전: ~60-95 m/s
					const v = dir.multiplyScalar( 35 + power * 60 );
					this.shootArrow( from, v, 'player', 1 + power * 1.2 );
					this.sound.bowRelease( power );
					this.stats.shots ++;
					this.reload = 0.35;

				}

				this.draw = 0;

			}

			if ( ! input.mouse.left ) this.draw = Math.max( 0, this.draw - dt * 4 );

			this.cdRocket -= dt;
			if ( input.hit( 'KeyF' ) && this.cdRocket <= 0 ) {

				this.cdRocket = 16;
				this.fireRockets();
				this.hud.banner( '', '신기전 발사!', 1.2 );

			}

			this.hud.setCrosshair( true, this.draw );
			this.hud.updateSkills( [ this.reload / 0.35, this.cdRocket / 16 ] );
			this.touch.updateCooldowns( [ this.reload / 0.35, this.cdRocket / 16 ] );

			// waves
			while ( this.spawnQueue.length && this.spawnQueue[ 0 ].at <= this.t ) {

				this.spawnEnemy( this.spawnQueue.shift().type );

			}

			const alive = this.enemies.filter( ( e ) => e.state !== 'dead' ).length;
			if ( alive === 0 && this.spawnQueue.length === 0 && this.waveDelay <= 0 ) {

				if ( this.wave >= WAVES.length - 1 ) this.finish( true );
				else {

					this.waveDelay = this.wave < 0 ? 0.01 : 6;
					if ( this.wave >= 0 ) {

						this.hud.banner( '격퇴!', '청군이 물러갔다 — 그러나 다시 온다', 3.5 );
						this.fortress = Math.min( 100, this.fortress + 15 );

					}

				}

			}

			if ( this.waveDelay > 0 ) {

				this.waveDelay -= dt;
				if ( this.waveDelay <= 0 ) {

					this.wave ++;
					this.spawnWave( this.wave );

				}

			}

			const live = this.cannons.filter( ( c ) => c.alive );
			if ( this.cannons.length ) this.hud.setBoss( live.length ? `홍이포 ${live.length}문` : null, live.length / this.cannons.length );
			const remain = alive + this.spawnQueue.length;
			this.hud.setObjective( this.wave >= 0 ? `${WAVES[ this.wave ].title} — 남은 청군 ${remain}` : '청군 접근 중…' );
			this.hud.setHP( this.fortress / 100, '성벽', `${Math.ceil( this.fortress )}` );
			this.hud.setScore( `처치 ${this.stats.kills} · 점수 ${this.stats.score}` );
			if ( this.fortress <= 0 ) this.finish( false );

		} else if ( this.state === 'attract' ) {

			this.look.yaw = Math.sin( this.t * 0.1 ) * 0.5;
			this.look.pitch = - 0.1;

		}

		if ( this.state !== 'cinema' ) {

			cam.rotation.set( this.look.pitch, this.look.yaw, 0 );
			// lean over the parapet when looking down
			const lean = clamp( ( - this.look.pitch - 0.25 ) * 1.6, 0, 1 );
			cam.position.set( this.basePos.x - Math.sin( this.look.yaw ) * lean * 0.8, this.basePos.y + lean * 0.45, this.basePos.z - Math.cos( this.look.yaw ) * lean * 0.8 );

		}
		// bow sway & draw
		const breath = Math.sin( this.t * 1.3 ) * 0.004;
		this.bow.position.set( 0.2 - this.draw * 0.05, - 0.15 + breath + this.draw * 0.03, - 0.55 + this.draw * 0.03 );
		this.bow.rotation.set( 0, 0.08 - this.draw * 0.05, - 0.32 + this.draw * 0.14 );
		this.bow.visible = this.state === 'play';
		this.updateBow( this.draw );

		this.updateEnemies( dt );
		this.updateAllies( dt );
		this.updateCannons( dt );
		this.updateProjectiles( dt );
		this.fx.update( dt );

		for ( const f of this.flags ) {

			const p = f.geometry.attributes.position, b = f.userData.base;
			for ( let i = 0; i < p.count; i ++ ) {

				const x = b[ i * 3 ];
				p.setZ( i, Math.sin( x * 2.5 - this.t * 7 + f.position.x ) * 0.15 * x );

			}

			p.needsUpdate = true;

		}

	}

	updateEnemies( dt ) {

		for ( const e of this.enemies ) {

			e.t += dt;
			const r = e.rig;
			if ( e.state === 'dead' ) {

				e.deadT += dt;
				if ( e.type === 'cav' ) {

					r.horse.rotation.z = Math.min( Math.PI / 2, e.deadT * 3 ) * e.fallDir;
					r.horse.position.y = - Math.min( 0.6, e.deadT * 1.5 );
					r.rider.root.rotation.x = - Math.min( 1.4, e.deadT * 3 );

				} else if ( e.fallFromLadder ) {

					e.y = Math.max( groundH( e.x, e.z ), e.y - dt * ( 4 + e.deadT * 12 ) );
					e.root.position.y = e.y;
					e.root.rotation.x = - Math.min( Math.PI / 2, e.deadT * 2.5 );

				} else {

					e.root.rotation.x = - Math.min( Math.PI / 2, e.deadT * 4 );

				}

				if ( e.deadT > 7 ) e.root.position.y -= dt * 0.6;
				if ( e.deadT > 10 ) e.remove = true;
				continue;

			}

			if ( this.state !== 'play' && this.state !== 'cinema' ) continue;

			if ( e.state === 'march' ) {

				const tzz = wallZ( e.tx ) - 4.2;
				let goalX = e.tx, goalZ = tzz;
				if ( e.type === 'cav' ) goalZ = wallZ( e.x ) + e.holdD;
				const dx = goalX - e.x, dz = goalZ - e.z;
				const d = Math.hypot( dx, dz );
				const sp = e.speed;
				if ( d < 1 ) {

					if ( e.type === 'cav' ) e.state = 'circle';
					else if ( e.type === 'ladder' ) {

						e.state = 'climb';
						r.ladder.rotation.set( 0, 0, 0 );
						r.ladder.position.set( 0, 0, 0 );
						this.scene.attach( r.ladder );
						r.ladder.position.set( e.x, e.y + 3.4, wallZ( e.x ) - 3.4 - 1.3 );
						r.ladder.rotation.set( - Math.PI / 2 + 0.3, 0, 0 );
						e.z = wallZ( e.x ) - 3.4 - 2.6;

					} else e.state = 'attack';

				} else {

					e.x += dx / d * sp * dt;
					e.z += dz / d * sp * dt;
					e.root.rotation.y = Math.atan2( dx, dz );

				}

				e.y = groundH( e.x, e.z );
				this.animWalk( e, sp );

			} else if ( e.state === 'circle' ) {

				// horse archers ride along the wall and shoot
				e.x += e.dir * e.speed * 0.7 * dt;
				if ( Math.abs( e.x ) > 110 ) e.dir *= - 1;
				e.z += ( wallZ( e.x ) + e.holdD - e.z ) * dt;
				e.y = groundH( e.x, e.z );
				e.root.rotation.y = e.dir > 0 ? Math.PI / 2 : - Math.PI / 2;
				this.animWalk( e, e.speed );
				e.fireCd -= dt;
				if ( e.fireCd <= 0 ) {

					e.fireCd = rand( 3, 5 );
					const from = new THREE.Vector3( e.x, e.y + 2.6, e.z );
					const tgt = new THREE.Vector3( e.x * 0.6 + rand( - 6, 6 ), WALL_TOP + rand( 0.5, 3 ), wallZ( e.x * 0.6 ) + rand( - 1, 4 ) );
					const v = this.aimVelocity( from, tgt, Math.hypot( tgt.x - from.x, tgt.z - from.z ) / 42 );
					this.shootArrow( from, v, 'enemy', 0.5 );

				}

			} else if ( e.state === 'climb' ) {

				e.climb += dt / 9;
				e.y = groundH( e.x, e.z ) + e.climb * ( WALL_TOP - groundH( e.x, e.z ) - 1 );
				e.z = wallZ( e.x ) - 3.4 - 2.6 + e.climb * 2.2;
				e.root.rotation.y = 0;
				r.armL.rotation.x = - 2.6 + Math.sin( e.t * 6 ) * 0.4;
				r.armR.rotation.x = - 2.6 - Math.sin( e.t * 6 ) * 0.4;
				r.legL.rotation.x = Math.sin( e.t * 6 ) * 0.6;
				r.legR.rotation.x = - Math.sin( e.t * 6 ) * 0.6;
				if ( e.climb >= 1 && this.state === 'cinema' ) e.climb = 0.95;
				else if ( e.climb >= 1 ) {

					this.damageFortress( 7 );
					this.hud.banner( '', '적이 성벽을 넘었다!', 1.5 );
					this.hud.flash();
					this.sound.hurt();
					e.remove = true;

				}

			} else if ( e.state === 'attack' ) {

				e.atkT += dt;
				r.armR.rotation.x = - 1.5 + Math.sin( e.t * 5 ) * 1.0;
				r.legL.rotation.x = r.legR.rotation.x = 0;
				e.root.rotation.y = 0;
				if ( e.atkT > 1 ) {

					e.atkT = 0;
					this.damageFortress( 0.35 );

				}

			} else if ( e.state === 'crew' ) {

				r.armR.rotation.x = Math.sin( e.t * 0.8 ) * 0.2;
				e.root.rotation.y = 0;

			}

			e.root.position.set( e.x, e.y, e.z );

		}

		for ( const e of this.enemies ) if ( e.remove ) {

			this.scene.remove( e.root );
			if ( e.rig.ladder && e.rig.ladder.parent === this.scene ) {

				const l = e.rig.ladder;
				setTimeout( () => this.scene.remove( l ), 4000 );

			}

			e.state = 'dead';

		}

		this.enemies = this.enemies.filter( ( e ) => ! e.remove );

	}

	animWalk( e, speed ) {

		const r = e.rig;
		const ph = e.t * speed * ( e.type === 'cav' ? 1.6 : 2.4 );
		if ( e.type === 'cav' ) {

			r.legs.forEach( ( l, i ) => l.rotation.x = Math.sin( ph + ( i % 2 ? Math.PI : 0 ) + ( i > 1 ? 0.6 : 0 ) ) * 0.7 );
			r.horse.position.y = Math.abs( Math.sin( ph ) ) * 0.18;
			r.tail.rotation.x = - 0.4 - Math.sin( ph ) * 0.2;

		} else {

			r.legL.rotation.x = Math.sin( ph ) * 0.6;
			r.legR.rotation.x = - Math.sin( ph ) * 0.6;
			if ( ! r.ladder || r.ladder.parent !== this.scene ) {

				r.armL.rotation.x = - Math.sin( ph ) * 0.4;
				if ( r.kind !== 'ladder' ) r.armR.rotation.x = Math.sin( ph ) * 0.3;
				else {

					r.armL.rotation.x = - 1.6; r.armR.rotation.x = - 1.6;

				}

			}

			r.hips.position.y = 0.88 + Math.abs( Math.cos( ph ) ) * 0.05;

		}

	}

	updateAllies( dt ) {

		for ( const a of this.allies ) {

			a.anim = Math.max( 0, a.anim - dt );
			a.rig.armR.rotation.x = - 1.2 + a.anim * 0.8;
			if ( this.state !== 'play' && ! ( this.state === 'cinema' && this.cineAllies ) ) continue;
			a.cd -= dt;
			if ( a.cd > 0 ) continue;
			a.cd = rand( 2.8, 5.5 );
			const cands = this.enemies.filter( ( e ) => e.state !== 'dead' && e.state !== 'crew' && Math.hypot( e.x - a.x, e.z - a.z ) < 200 );
			if ( ! cands.length ) continue;
			// prefer the closest threats (ladders!)
			cands.sort( ( p, q ) => ( p.z - wallZ( p.x ) ) < ( q.z - wallZ( q.x ) ) ? 1 : - 1 );
			const e = cands[ Math.floor( Math.random() * Math.min( 3, cands.length ) ) ];
			const from = new THREE.Vector3( a.x, WALL_TOP + 1.6, a.z - 1.2 );
			const dist = Math.hypot( e.x - a.x, e.z - a.z );
			const tt = dist / 55 + 0.15;
			const mv = e.state === 'march' ? e.speed : 0;
			const head = Math.atan2( Math.sin( e.root.rotation.y ), Math.cos( e.root.rotation.y ) );
			const tgt = new THREE.Vector3( e.x + Math.sin( head ) * mv * tt + rand( - 1.6, 1.6 ), e.y + 1.1, e.z + Math.cos( head ) * mv * tt + rand( - 1.6, 1.6 ) );
			this.shootArrow( from, this.aimVelocity( from, tgt, tt ), 'ally', 2 );
			a.anim = 0.4;

		}

	}

	updateCannons( dt ) {

		for ( const c of this.cannons ) {

			if ( ! c.alive || this.state !== 'play' ) continue;
			c.cd -= dt;
			if ( c.cd <= 0 ) {

				c.cd = rand( 8, 11 );
				const muzzle = c.obj.userData.muzzle.getWorldPosition( new THREE.Vector3() );
				const tx = clamp( this.camera.position.x + rand( - 35, 35 ), - 120, 120 );
				const tgt = new THREE.Vector3( tx, WALL_TOP - rand( 0, 4 ), wallZ( tx ) - 3.2 );
				const v = this.aimVelocity( muzzle, tgt, 3.4 );
				this.fx.muzzle( muzzle, v.clone().normalize(), 2.2 );
				this.sound.cannon( 50 );
				const m = new THREE.Mesh( new THREE.SphereGeometry( 0.35, 10, 8 ), materials.iron );
				m.position.copy( muzzle );
				this.scene.add( m );
				this.cannonBalls.push( { mesh: m, pos: m.position, vel: v, life: 6 } );

			}

		}

	}

	updateProjectiles( dt ) {

		const cam = this.camera;
		// arrows (substepped segment tests)
		const keep = [];
		for ( const a of this.arrows ) {

			a.life -= dt;
			let dead = a.life <= 0;
			const steps = 3;
			for ( let s = 0; s < steps && ! dead; s ++ ) {

				const h = dt / steps;
				a.vel.y -= G * h;
				a.pos.addScaledVector( a.vel, h );
				if ( a.owner !== 'enemy' ) {

					for ( const e of this.enemies ) {

						if ( e.state === 'dead' ) continue;
						const dx = a.pos.x - e.x, dz = a.pos.z - e.z;
						if ( dx * dx + dz * dz < e.radius * e.radius && a.pos.y > e.y && a.pos.y < e.y + e.height ) {

							this.hitEnemy( e, a.dmg, a.pos.clone(), a.owner );
							this.sound.arrowHit( cam.position.distanceTo( a.pos ) * 0.3 );
							dead = true;
							break;

						}

					}

				} else {

					// enemy arrows thud into the wall top
					if ( a.pos.y < WALL_TOP + 1.4 && a.pos.z > wallZ( a.pos.x ) - 3.5 ) {

						this.damageFortress( 0.6 );
						this.stickArrow( a );
						if ( a.pos.distanceTo( cam.position ) < 9 ) {

							this.sound.arrowHit( 0 );
							this.engine.addShake( 0.1 );

						}

						dead = true;

					}

				}

				if ( ! dead && a.pos.y < groundH( a.pos.x, a.pos.z ) ) {

					this.stickArrow( a );
					this.fx.snowPuff( a.pos, 0.4 );
					dead = true;

				}

			}

			if ( ! dead ) a.mesh.lookAt( a.pos.clone().add( a.vel ) );
			if ( dead && ! a.stuck ) this.scene.remove( a.mesh );
			if ( ! dead ) keep.push( a );

		}

		this.arrows = keep;
		this.stuck = this.stuck.filter( ( s ) => {

			s.life -= dt;
			if ( s.life <= 0 ) this.scene.remove( s.mesh );
			return s.life > 0;

		} );

		// rockets (신기전)
		this.rockets = this.rockets.filter( ( r ) => {

			r.life -= dt;
			r.vel.y -= G * dt;
			r.pos.addScaledVector( r.vel, dt );
			r.mesh.lookAt( r.pos.clone().add( r.vel ) );
			this.fx.trail( r.pos, true );
			const gh = groundH( r.pos.x, r.pos.z );
			if ( r.pos.y < gh || r.life <= 0 ) {

				this.scene.remove( r.mesh );
				const p = new THREE.Vector3( r.pos.x, gh + 0.5, r.pos.z );
				this.fx.explosion( p, 0.75 );
				this.fx.snowPuff( p, 1.5 );
				this.sound.explosion( cam.position.distanceTo( p ) * 0.25 );
				for ( const e of this.enemies ) {

					if ( e.state === 'dead' ) continue;
					if ( Math.hypot( e.x - p.x, e.z - p.z ) < 6 && Math.abs( e.y - p.y ) < 6 ) {

						this.killEnemy( e, true );
						this.stats.hits ++;

					}

				}

				return false;

			}

			return true;

		} );

		// 홍이포 cannonballs
		this.cannonBalls = this.cannonBalls.filter( ( b ) => {

			b.life -= dt;
			b.vel.y -= G * dt;
			b.pos.addScaledVector( b.vel, dt );
			if ( Math.random() < 0.7 ) this.fx.smoke.spawn( { pos: b.pos.clone(), vel: new THREE.Vector3(), life: 1, size0: 0.4, size1: 1.4, color0: [ 0.6, 0.6, 0.6 ], drag: 1 } );
			if ( b.pos.z > wallZ( b.pos.x ) - 3.6 || b.life <= 0 || b.pos.y < groundH( b.pos.x, b.pos.z ) ) {

				this.scene.remove( b.mesh );
				this.fx.explosion( b.pos.clone(), 1.6 );
				const d = b.pos.distanceTo( cam.position );
				this.sound.explosion( d * 0.3 );
				this.engine.addShake( clamp( 1.6 - d / 40, 0.15, 1.4 ) );
				this.damageFortress( 5 );
				if ( d < 20 ) this.hud.flash();
				return false;

			}

			return true;

		} );

	}

	stickArrow( a ) {

		a.stuck = true;
		this.stuck.push( { mesh: a.mesh, life: 8 } );
		if ( this.stuck.length > 120 ) this.scene.remove( this.stuck.shift().mesh );

	}

	finish( win ) {

		if ( this.state !== 'play' ) return;
		this.state = 'ended';
		this.sound.setDrums( false );
		this.input.exitLock();
		this.touch.show( false );
		this.hud.setCrosshair( false );
		this.hud.setBoss( null );
		if ( win ) {

			this.sound.fanfare();
			this.hud.banner( '성을 지켜냈다', '그러나 겨울은 길었다…', 4 );

		} else {

			this.sound.gong();
			this.hud.banner( '성벽 붕괴', '남한산성이 위태롭다', 4 );

		}

		setTimeout( () => this.onEnd( { win, stats: this.stats, fortress: this.fortress } ), 3800 );

	}

}
