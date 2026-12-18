import * as THREE from 'three/webgpu';
import { canvasTexture, fbm } from './fx.js';

/*
 * All models are procedural (built from code) — no external asset files.
 * Convention: every vehicle/character faces +Z, root at waterline / feet.
 */

const M = {};
function mat( key, make ) {

	if ( ! M[ key ] ) M[ key ] = make();
	return M[ key ];

}

const std = ( color, opts = {} ) => new THREE.MeshStandardNodeMaterial( { color, roughness: 0.85, metalness: 0, flatShading: true, ...opts } );

function woodTexture( base = '#5b3a22', dark = '#3a2414' ) {

	return canvasTexture( 256, 256, ( g, w, h ) => {

		g.fillStyle = base; g.fillRect( 0, 0, w, h );
		for ( let y = 0; y < h; y += 32 ) {

			g.fillStyle = dark; g.fillRect( 0, y, w, 3 );
			for ( let i = 0; i < 40; i ++ ) {

				g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
				g.fillRect( Math.random() * w, y + 3 + Math.random() * 28, Math.random() * 80 + 20, 1 );

			}

			for ( let x = ( y / 32 % 2 ) * 64; x < w; x += 128 ) {

				g.fillStyle = dark; g.fillRect( x, y, 2, 32 );

			}

		}

	}, { repeat: [ 2, 1 ] } );

}

export const materials = {
	get wood() {

		return mat( 'wood', () => std( 0xffffff, { map: woodTexture(), flatShading: false } ) );

	},
	get darkWood() {

		return mat( 'darkWood', () => std( 0xffffff, { map: woodTexture( '#2b1d14', '#150d08' ), flatShading: false } ) );

	},
	get redLacquer() {

		return mat( 'red', () => std( 0x8e2a1d, { roughness: 0.6 } ) );

	},
	get black() {

		return mat( 'black', () => std( 0x15120f, { roughness: 0.5 } ) );

	},
	get gold() {

		return mat( 'gold', () => std( 0xc99a2e, { roughness: 0.35, metalness: 0.8 } ) );

	},
	get iron() {

		return mat( 'iron', () => std( 0x2b2c2e, { roughness: 0.45, metalness: 0.7 } ) );

	},
	get bronze() {

		return mat( 'bronze', () => std( 0x5a3d1e, { roughness: 0.4, metalness: 0.8 } ) );

	},
	get skin() {

		return mat( 'skin', () => std( 0xd2a079 ) );

	},
	get rope() {

		return mat( 'rope', () => std( 0x9b8460 ) );

	},
	get white() {

		return mat( 'white', () => std( 0xe8e2d2 ) );

	},
	get tile() {

		return mat( 'tile', () => std( 0xffffff, {
			side: THREE.DoubleSide, flatShading: false,
			map: canvasTexture( 128, 128, ( g, w, h ) => {

				g.fillStyle = '#4a4d52'; g.fillRect( 0, 0, w, h );
				for ( let x = 0; x < w; x += 16 ) {

					const grd = g.createLinearGradient( x, 0, x + 16, 0 );
					grd.addColorStop( 0, '#2c2e32' ); grd.addColorStop( 0.5, '#5d6066' ); grd.addColorStop( 1, '#2c2e32' );
					g.fillStyle = grd; g.fillRect( x, 0, 16, h );

				}

				for ( let y = 0; y < h; y += 16 ) {

					g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect( 0, y, w, 2 );

				}

			}, { repeat: [ 4, 2 ] } ),
		} ) );

	},
};

function mesh( geo, material, x = 0, y = 0, z = 0, parent = null, shadow = true ) {

	const m = new THREE.Mesh( geo, material );
	m.position.set( x, y, z );
	m.castShadow = shadow;
	m.receiveShadow = true;
	if ( parent ) parent.add( m );
	return m;

}

/** Ship hull: tapered, sheered box. */
export function hullGeometry( L, W, H, { bowSharp = 1, flatBottom = 0.45, sheer = 0.35 } = {} ) {

	const g = new THREE.BoxGeometry( W, H, L, 6, 4, 20 );
	const p = g.attributes.position;
	for ( let i = 0; i < p.count; i ++ ) {

		let x = p.getX( i ), y = p.getY( i );
		const z = p.getZ( i );
		const t = z / ( L / 2 );
		const v = Math.min( 1, Math.max( 0, ( y + H / 2 ) / H ) );
		const endTaper = 1 - Math.pow( Math.abs( t ), t > 0 ? 2.2 : 3 ) * ( t > 0 ? 0.78 * bowSharp : 0.55 );
		const wf = flatBottom + ( 1 - flatBottom ) * Math.pow( v, 0.55 );
		x *= Math.max( 0.05, endTaper ) * wf;
		y += Math.pow( Math.abs( t ), 2 ) * H * sheer;
		if ( v < 0.5 ) y += Math.pow( Math.abs( t ), 2.5 ) * H * 0.45 * ( 1 - v );
		p.setXYZ( i, x, y, z );

	}

	g.computeVertexNormals();
	return g;

}

function flagTexture( bg, fg, text = '', border = '#c99a2e' ) {

	return canvasTexture( 128, 128, ( g, w, h ) => {

		g.fillStyle = bg; g.fillRect( 0, 0, w, h );
		g.fillStyle = border;
		for ( let i = 0; i < 8; i ++ ) {

			g.beginPath(); g.moveTo( w - 18, i * 16 ); g.lineTo( w, i * 16 + 8 ); g.lineTo( w - 18, i * 16 + 16 ); g.fill();

		}

		if ( text ) {

			g.fillStyle = fg; g.font = 'bold 72px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
			g.fillText( text, w / 2 - 8, h / 2 + 4 );

		}

	} );

}

/** A waving flag mesh: returns mesh; call flag.userData.wave(t) each frame. */
export function makeFlag( w, h, material ) {

	const geo = new THREE.PlaneGeometry( w, h, 8, 3 );
	geo.translate( w / 2, 0, 0 );
	const base = geo.attributes.position.array.slice();
	const m = new THREE.Mesh( geo, material );
	m.castShadow = true;
	m.userData.wave = ( t ) => {

		const p = geo.attributes.position;
		for ( let i = 0; i < p.count; i ++ ) {

			const x = base[ i * 3 ];
			p.setZ( i, Math.sin( x * 2.2 - t * 6 ) * 0.18 * x );

		}

		p.needsUpdate = true;
		geo.computeVertexNormals();

	};

	return m;

}

/** Korean hip roof (우진각/모임) with upturned eaves (처마 곡선). */
export function roofGeometry( w, d, h, { curl = 0.6, sag = 0.25, seg = 10 } = {} ) {

	const positions = [], uvs = [], indices = [];
	const ridgeHalf = Math.max( 0, ( w - d ) / 2 );
	const E = [ [ - w / 2, - d / 2 ], [ w / 2, - d / 2 ], [ w / 2, d / 2 ], [ - w / 2, d / 2 ] ];
	const R = [ [ - ridgeHalf, 0 ], [ ridgeHalf, 0 ], [ ridgeHalf, 0 ], [ - ridgeHalf, 0 ] ];
	for ( let f = 0; f < 4; f ++ ) {

		const a = E[ f ], b = E[ ( f + 1 ) % 4 ];
		const ra = R[ f ], rb = R[ ( f + 1 ) % 4 ];
		const start = positions.length / 3;
		for ( let j = 0; j <= seg; j ++ ) {

			const v = j / seg;
			for ( let i = 0; i <= seg; i ++ ) {

				const u = i / seg;
				const ex = a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * u, ez = a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * u;
				const rx = ra[ 0 ] + ( rb[ 0 ] - ra[ 0 ] ) * u, rz = ra[ 1 ] + ( rb[ 1 ] - ra[ 1 ] ) * u;
				const x = ex + ( rx - ex ) * v, z = ez + ( rz - ez ) * v;
				let y = h * v;
				y -= Math.sin( v * Math.PI ) * sag * h * 0.5; // concave slope
				const corner = Math.pow( Math.abs( u * 2 - 1 ), 3 );
				y += corner * curl * ( 1 - v ) * ( 1 - v );
				positions.push( x, y, z );
				uvs.push( u * ( w / 4 ), v * ( h / 2 ) );

			}

		}

		for ( let j = 0; j < seg; j ++ ) for ( let i = 0; i < seg; i ++ ) {

			const A = start + j * ( seg + 1 ) + i, B = A + 1, C = A + seg + 1, D = C + 1;
			indices.push( A, B, C, B, D, C );

		}

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	g.setIndex( indices );
	g.computeVertexNormals();
	return g;

}

export function pavilion( w, d, colH, roofH, { cols = 4, parent = null } = {} ) {

	const g = new THREE.Group();
	const colGeo = new THREE.CylinderGeometry( 0.22, 0.25, colH, 8 );
	for ( let i = 0; i < cols; i ++ ) for ( const zz of [ - d / 2 + 0.4, d / 2 - 0.4 ] ) {

		const x = - w / 2 + 0.4 + ( w - 0.8 ) * ( i / ( cols - 1 ) );
		mesh( colGeo, materials.redLacquer, x, colH / 2, zz, g );

	}

	// 단청 beam band
	const beamMat = mat( 'dancheong', () => std( 0xffffff, {
		map: canvasTexture( 256, 32, ( c, W, H ) => {

			c.fillStyle = '#2f6b4f'; c.fillRect( 0, 0, W, H );
			const cols2 = [ '#c0392b', '#e2b13c', '#1f4e79', '#f2eee3' ];
			for ( let x = 0; x < W; x += 32 ) {

				cols2.forEach( ( cc, i ) => {

					c.fillStyle = cc; c.fillRect( x + 4 + i * 6, 6, 5, H - 12 );

				} );

			}

		}, { repeat: [ 3, 1 ] } ),
	} ) );
	mesh( new THREE.BoxGeometry( w + 0.3, 0.6, d + 0.3 ), beamMat, 0, colH + 0.3, 0, g );
	const roof = mesh( roofGeometry( w + 3.2, d + 3.2, roofH, { curl: 0.9 } ), materials.tile, 0, colH + 0.55, 0, g );
	roof.castShadow = true;
	// ridge
	mesh( new THREE.BoxGeometry( Math.max( 0.5, w - d ) + 0.6, 0.35, 0.5 ), materials.black, 0, colH + 0.55 + roofH * 0.97, 0, g );
	if ( parent ) parent.add( g );
	return g;

}

/* ----------------------------------------------------------------------------
 *  SHIPS
 * -------------------------------------------------------------------------- */

function hexTexture() {

	return canvasTexture( 256, 256, ( g, w, h ) => {

		g.fillStyle = '#2d3a38'; g.fillRect( 0, 0, w, h );
		const r = 16, hh = Math.sqrt( 3 ) * r;
		g.lineWidth = 3;
		for ( let row = - 1; row < h / hh + 1; row ++ ) for ( let col = - 1; col < w / ( r * 1.5 ) + 1; col ++ ) {

			const cx = col * r * 1.5, cy = row * hh + ( col % 2 ? hh / 2 : 0 );
			g.beginPath();
			for ( let k = 0; k < 6; k ++ ) {

				const a = Math.PI / 3 * k;
				g.lineTo( cx + Math.cos( a ) * ( r - 1.5 ), cy + Math.sin( a ) * ( r - 1.5 ) );

			}

			g.closePath();
			g.fillStyle = `hsl(170, 12%, ${18 + Math.random() * 10}%)`;
			g.fill();
			g.strokeStyle = '#141a19'; g.stroke();

		}

	}, { repeat: [ 3, 2 ] } );

}

function sideWallTexture( base, port = '#120c08', ports = 8 ) {

	return canvasTexture( 512, 64, ( g, w, h ) => {

		g.fillStyle = base; g.fillRect( 0, 0, w, h );
		for ( let i = 0; i < 18; i ++ ) {

			g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect( 0, i * 4, w, 1 );

		}

		for ( let i = 0; i < ports; i ++ ) {

			const x = ( i + 0.5 ) * w / ports;
			g.fillStyle = port; g.fillRect( x - 9, h / 2 - 9, 18, 18 );
			g.strokeStyle = '#c99a2e'; g.lineWidth = 2; g.strokeRect( x - 11, h / 2 - 11, 22, 22 );

		}

	} );

}

function addOars( ship, L, W, n, y ) {

	const oarGeo = new THREE.BoxGeometry( 0.12, 0.12, 5 );
	oarGeo.translate( 0, 0, 2.5 );
	ship.userData.oars = [];
	for ( const side of [ 1, - 1 ] ) for ( let i = 0; i < n; i ++ ) {

		const pivot = new THREE.Group();
		pivot.position.set( side * W * 0.5, y, - L * 0.3 + ( L * 0.55 ) * ( i / ( n - 1 ) ) );
		const oar = mesh( oarGeo, materials.wood, 0, 0, 0, pivot, false );
		oar.rotation.y = side * Math.PI / 2;
		pivot.userData.side = side;
		pivot.userData.phase = i * 0.15;
		ship.add( pivot );
		ship.userData.oars.push( pivot );

	}

}

export function animateOars( ship, t, speed ) {

	if ( ! ship.userData.oars ) return;
	const s = Math.min( 1, Math.abs( speed ) / 4 ) * 0.5 + 0.1;
	for ( const o of ship.userData.oars ) {

		const ph = t * 2.6 - o.userData.phase;
		o.rotation.y = Math.sin( ph ) * 0.45 * s * o.userData.side;
		o.rotation.z = ( - 0.55 + Math.cos( ph ) * 0.2 * s ) * o.userData.side;

	}

}

/** 거북선 (Turtle ship). */
export function turtleShip() {

	const L = 28, W = 8.4;
	const ship = new THREE.Group();
	const body = new THREE.Group();
	ship.add( body );

	mesh( hullGeometry( L, W, 3.2, { bowSharp: 0.7, flatBottom: 0.55 } ), materials.wood, 0, 0.1, 0, body );

	const wallTex = sideWallTexture( '#6b3b24', '#0d0805', 10 );
	const wallMat = std( 0xffffff, { map: wallTex } );
	mesh( new THREE.BoxGeometry( W * 0.86, 1.6, L * 0.78 ), [ wallMat, wallMat, materials.wood, materials.wood, std( 0x6b3b24 ), std( 0x6b3b24 ) ], 0, 2.25, - 0.4, body );

	// turtle shell roof
	const shellGeo = new THREE.CylinderGeometry( W * 0.45, W * 0.45, L * 0.8, 20, 1, false, - Math.PI / 2, Math.PI );
	shellGeo.rotateX( - Math.PI / 2 );
	shellGeo.scale( 1, 0.55, 1 );
	const shellMat = std( 0xffffff, { map: hexTexture(), roughness: 0.55, metalness: 0.35, flatShading: false } );
	mesh( shellGeo, shellMat, 0, 3.0, - 0.4, body );

	// spikes (철첨) — instanced
	const spikeGeo = new THREE.ConeGeometry( 0.07, 0.55, 5 );
	spikeGeo.translate( 0, 0.27, 0 );
	const spikes = new THREE.InstancedMesh( spikeGeo, materials.iron, 15 * 9 );
	const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3( 0, 1, 0 );
	let n = 0;
	for ( let i = 0; i < 15; i ++ ) for ( let j = 0; j < 9; j ++ ) {

		const z = - L * 0.37 + ( L * 0.72 ) * ( i / 14 ) - 0.4;
		const a = 0.18 + ( Math.PI - 0.36 ) * ( j / 8 );
		if ( j === 4 ) continue; // cross walkway on top
		const R = W * 0.45;
		const x = Math.cos( a ) * R, y = Math.sin( a ) * R * 0.55 + 3.0;
		const nrm = new THREE.Vector3( Math.cos( a ) * 0.55, Math.sin( a ), 0 ).normalize();
		q.setFromUnitVectors( up, nrm );
		m4.compose( new THREE.Vector3( x, y, z ), q, new THREE.Vector3( 1, 1, 1 ) );
		spikes.setMatrixAt( n ++, m4 );

	}

	spikes.count = n;
	spikes.castShadow = true;
	body.add( spikes );
	mesh( new THREE.BoxGeometry( 0.6, 0.15, L * 0.8 ), materials.darkWood, 0, 3.0 + W * 0.45 * 0.55, - 0.4, body );
	mesh( new THREE.BoxGeometry( W * 0.9, 0.15, 0.6 ), materials.darkWood, 0, 3.0 + W * 0.45 * 0.55 - 0.05, - 0.4, body );

	// 용두 (dragon head)
	const dragon = new THREE.Group();
	dragon.position.set( 0, 2.4, L * 0.41 );
	body.add( dragon );
	const neck = mesh( new THREE.CylinderGeometry( 0.55, 0.8, 2.4, 8 ), materials.redLacquer, 0, 0.8, 0.5, dragon );
	neck.rotation.x = 0.9;
	const head = new THREE.Group();
	head.position.set( 0, 1.7, 1.5 );
	dragon.add( head );
	mesh( new THREE.BoxGeometry( 1.2, 0.9, 1.7 ), materials.gold, 0, 0, 0.3, head );
	mesh( new THREE.BoxGeometry( 1.1, 0.35, 1.5 ), materials.redLacquer, 0, - 0.55, 0.45, head ).rotation.x = 0.25;
	for ( const s of [ - 1, 1 ] ) {

		const horn = mesh( new THREE.ConeGeometry( 0.12, 0.9, 6 ), materials.gold, s * 0.4, 0.6, - 0.4, head );
		horn.rotation.x = - 0.9;
		const eyeMat = mat( 'dragonEye', () => new THREE.MeshBasicNodeMaterial( { color: new THREE.Color( 4, 2.5, 0.4 ) } ) );
		mesh( new THREE.SphereGeometry( 0.12, 8, 6 ), eyeMat, s * 0.45, 0.2, 0.75, head, false );
		mesh( new THREE.BoxGeometry( 0.06, 0.06, 0.9 ), materials.black, s * 0.35, - 0.2, 1.2, head ).rotation.y = s * 0.5;

	}

	ship.userData.dragonMouth = new THREE.Object3D();
	ship.userData.dragonMouth.position.set( 0, - 0.3, 1.3 );
	head.add( ship.userData.dragonMouth );

	// stern tail + flags
	mesh( new THREE.ConeGeometry( 0.5, 2, 6 ), materials.redLacquer, 0, 2.6, - L * 0.47, body ).rotation.x = - 1.9;
	const flagMats = [
		std( 0xffffff, { map: flagTexture( '#a3251c', '#f2e6c8', '帥' ), side: THREE.DoubleSide, flatShading: false } ),
		std( 0xffffff, { map: flagTexture( '#1f3d73', '#f2e6c8', '令' ), side: THREE.DoubleSide, flatShading: false } ),
	];
	ship.userData.flags = [];
	[ [ - 1.6, flagMats[ 0 ] ], [ 1.6, flagMats[ 1 ] ] ].forEach( ( [ x, fm ] ) => {

		mesh( new THREE.CylinderGeometry( 0.06, 0.06, 5, 6 ), materials.darkWood, x, 6.2, - L * 0.33, body );
		const f = makeFlag( 2, 1.4, fm );
		f.position.set( x, 7.9, - L * 0.33 );
		f.rotation.y = Math.PI / 2;
		body.add( f );
		ship.userData.flags.push( f );

	} );

	addOars( ship, L, W * 0.9, 8, 1.0 );
	body.traverse( ( o ) => {

		if ( o.isMesh ) o.castShadow = true;

	} );
	ship.userData.body = body;
	ship.userData.dims = { halfL: L / 2, halfW: W / 2, height: 6 };
	return ship;

}

function sailTexture( kind ) {

	return canvasTexture( 256, 256, ( g, w, h ) => {

		if ( kind === 'korean' ) {

			g.fillStyle = '#d8ccb0'; g.fillRect( 0, 0, w, h );
			g.fillStyle = '#6b5236';
			for ( let y = 12; y < h; y += 30 ) g.fillRect( 0, y, w, 5 );

		} else {

			g.fillStyle = '#e7dfcd'; g.fillRect( 0, 0, w, h );
			g.fillStyle = 'rgba(0,0,0,0.18)';
			for ( let x = 0; x < w; x += 32 ) g.fillRect( x, 0, 3, h );
			g.fillStyle = '#1a1512';
			g.beginPath(); g.arc( w / 2, h / 2, 58, 0, Math.PI * 2 ); g.fill();
			g.fillStyle = '#e7dfcd';
			g.beginPath(); g.arc( w / 2, h / 2, 44, 0, Math.PI * 2 ); g.fill();
			g.fillStyle = '#1a1512'; g.fillRect( w / 2 - 44, h / 2 - 7, 88, 14 );

		}

	} );

}

/** 판옥선 (Panokseon) — allied flagships in 학익진. */
export function panokseon() {

	const L = 33, W = 11;
	const ship = new THREE.Group();
	const body = new THREE.Group();
	ship.add( body );
	mesh( hullGeometry( L, W, 3.6, { bowSharp: 0.55, flatBottom: 0.6 } ), materials.wood, 0, 0.2, 0, body );
	const wallMat = std( 0xffffff, { map: sideWallTexture( '#7a4a2a', '#140b06', 12 ) } );
	mesh( new THREE.BoxGeometry( W * 0.95, 2.2, L * 0.82 ), [ wallMat, wallMat, materials.wood, materials.wood, materials.wood, materials.wood ], 0, 2.9, 0, body );
	// shields with painted faces (방패판)
	const shieldMat = mat( 'shield', () => std( 0xffffff, {
		map: canvasTexture( 256, 64, ( g, w, h ) => {

			g.fillStyle = '#e9e1cf'; g.fillRect( 0, 0, w, h );
			for ( let x = 0; x < w; x += 32 ) {

				g.fillStyle = [ '#b3261e', '#1f4e79', '#2f6b4f', '#e2b13c' ][ ( x / 32 ) % 4 ];
				g.beginPath(); g.arc( x + 16, h / 2, 11, 0, Math.PI * 2 ); g.fill();

			}

		} ),
	} ) );
	mesh( new THREE.BoxGeometry( W * 0.98, 1.0, L * 0.7 ), [ shieldMat, shieldMat, materials.wood, materials.wood, shieldMat, shieldMat ], 0, 4.5, 0, body );
	mesh( new THREE.BoxGeometry( W * 0.9, 0.2, L * 0.72 ), materials.darkWood, 0, 4.0, 0, body );
	// 장대 (command pavilion)
	const pav = pavilion( 4.4, 3.6, 2.2, 1.8 );
	pav.position.set( 0, 4.1, - L * 0.12 );
	body.add( pav );
	// masts + sails
	ship.userData.flags = [];
	for ( const [ z, hgt ] of [ [ L * 0.18, 14 ], [ - L * 0.05, 12 ] ] ) {

		mesh( new THREE.CylinderGeometry( 0.18, 0.25, hgt, 8 ), materials.darkWood, 0, 4 + hgt / 2, z, body );
		const sail = mesh( new THREE.PlaneGeometry( 6, hgt * 0.5, 1, 4 ), mat( 'ksail', () => std( 0xffffff, { map: sailTexture( 'korean' ), side: THREE.DoubleSide, flatShading: false } ) ), 0, 4 + hgt * 0.55, z + 0.3, body );
		sail.rotation.y = Math.PI;

	}

	const fm = std( 0xffffff, { map: flagTexture( '#a3251c', '#f2e6c8', '帥' ), side: THREE.DoubleSide, flatShading: false } );
	mesh( new THREE.CylinderGeometry( 0.06, 0.06, 6, 6 ), materials.darkWood, 0, 11, - L * 0.12, body );
	const f = makeFlag( 2.6, 1.8, fm );
	f.position.set( 0, 13.2, - L * 0.12 );
	f.rotation.y = Math.PI / 2;
	body.add( f );
	ship.userData.flags.push( f );
	addOars( ship, L, W * 0.98, 9, 1.3 );
	ship.userData.body = body;
	ship.userData.dims = { halfL: L / 2, halfW: W / 2, height: 8 };
	return ship;

}

/** 세키부네 (medium Japanese warship). */
export function sekibune() {

	const L = 20, W = 5.2;
	const ship = new THREE.Group();
	const body = new THREE.Group();
	ship.add( body );
	mesh( hullGeometry( L, W, 2.4, { bowSharp: 1.1, flatBottom: 0.35, sheer: 0.5 } ), materials.darkWood, 0, 0, 0, body );
	const wallMat = std( 0xffffff, { map: sideWallTexture( '#2a211a', '#070504', 7 ) } );
	mesh( new THREE.BoxGeometry( W * 0.92, 1.5, L * 0.7 ), [ wallMat, wallMat, materials.black, materials.black, materials.black, materials.black ], 0, 1.8, - 0.5, body );
	mesh( new THREE.BoxGeometry( W * 0.7, 1.3, 3 ), materials.black, 0, 3.1, - L * 0.22, body );
	mesh( new THREE.CylinderGeometry( 0.12, 0.16, 10, 6 ), materials.darkWood, 0, 6, 1.5, body );
	const sail = mesh( new THREE.PlaneGeometry( 4.6, 5, 1, 1 ), mat( 'jsail', () => std( 0xffffff, { map: sailTexture( 'jp' ), side: THREE.DoubleSide, flatShading: false } ) ), 0, 7.4, 1.7, body );
	sail.rotation.y = Math.PI;
	addNobori( ship, body, [ [ - 1.6, - L * 0.35 ], [ 1.6, - L * 0.35 ] ], 5 );
	addOars( ship, L, W * 0.92, 6, 0.8 );
	ship.userData.body = body;
	ship.userData.dims = { halfL: L / 2, halfW: W / 2, height: 5 };
	return ship;

}

function addNobori( ship, body, spots, hgt ) {

	ship.userData.flags = ship.userData.flags || [];
	const nm = mat( 'nobori', () => std( 0xffffff, {
		side: THREE.DoubleSide, flatShading: false,
		map: canvasTexture( 32, 128, ( g, w, h ) => {

			g.fillStyle = '#ece4d0'; g.fillRect( 0, 0, w, h );
			g.fillStyle = '#16120f'; g.fillRect( 0, 0, w, 18 );
			g.beginPath(); g.arc( w / 2, 48, 10, 0, Math.PI * 2 ); g.fill();

		} ),
	} ) );
	for ( const [ x, z ] of spots ) {

		mesh( new THREE.CylinderGeometry( 0.05, 0.05, hgt, 5 ), materials.darkWood, x, 2.5 + hgt / 2, z, body );
		const f = makeFlag( 0.7, 2.6, nm );
		f.rotation.z = - Math.PI / 2;
		f.position.set( x, 2.5 + hgt - 0.05, z );
		body.add( f );

	}

}

/** 아타케부네 (Atakebune) — the enemy flagship. */
export function atakebune() {

	const L = 38, W = 12.5;
	const ship = new THREE.Group();
	const body = new THREE.Group();
	ship.add( body );
	mesh( hullGeometry( L, W, 3.8, { bowSharp: 0.6, flatBottom: 0.6, sheer: 0.2 } ), materials.darkWood, 0, 0.2, 0, body );
	const wallMat = std( 0xffffff, { map: sideWallTexture( '#1c1714', '#050403', 14 ) } );
	mesh( new THREE.BoxGeometry( W * 0.98, 3.2, L * 0.84 ), [ wallMat, wallMat, materials.black, materials.black, materials.black, materials.black ], 0, 3.4, 0, body );
	// yagura (tower)
	mesh( new THREE.BoxGeometry( W * 0.6, 3, L * 0.35 ), materials.black, 0, 6.5, - L * 0.08, body );
	const r1 = mesh( roofGeometry( W * 0.6 + 2.5, L * 0.35 + 2.5, 1.6, { curl: 0.5 } ), materials.tile, 0, 8, - L * 0.08, body );
	r1.rotation.y = Math.PI / 2;
	mesh( new THREE.BoxGeometry( W * 0.38, 2.4, W * 0.38 ), materials.black, 0, 9.6, - L * 0.08, body );
	mesh( roofGeometry( W * 0.38 + 2.2, W * 0.38 + 2.2, 1.8, { curl: 0.5 } ), materials.tile, 0, 10.8, - L * 0.08, body );
	mesh( new THREE.BoxGeometry( W * 0.7, 0.2, L * 0.4 ), materials.gold, 0, 5.05, - L * 0.08, body );
	addNobori( ship, body, [ [ - 4.5, - L * 0.38 ], [ 4.5, - L * 0.38 ], [ - 4.5, L * 0.3 ], [ 4.5, L * 0.3 ], [ 0, L * 0.4 ] ], 7 );
	mesh( new THREE.CylinderGeometry( 0.2, 0.3, 16, 8 ), materials.darkWood, 0, 9, L * 0.2, body );
	const sail = mesh( new THREE.PlaneGeometry( 8, 8 ), mat( 'jsail', () => std( 0xffffff, { map: sailTexture( 'jp' ), side: THREE.DoubleSide } ) ), 0, 12, L * 0.2 + 0.3, body );
	sail.rotation.y = Math.PI;
	addOars( ship, L, W, 10, 1.2 );
	ship.userData.body = body;
	ship.userData.dims = { halfL: L / 2, halfW: W / 2, height: 10 };
	return ship;

}

/** Rocky green island. */
export function island( radius, height, seed = 0 ) {

	const geo = new THREE.ConeGeometry( radius, height, 64, 16 );
	geo.translate( 0, height / 2 - 6, 0 );
	const p = geo.attributes.position;
	const colors = [];
	const c = new THREE.Color();
	for ( let i = 0; i < p.count; i ++ ) {

		let x = p.getX( i ), y = p.getY( i ), z = p.getZ( i );
		const a = Math.atan2( z, x );
		const n = fbm( Math.cos( a ) * 2 + seed, Math.sin( a ) * 2 + y * 0.03 + seed, 4 );
		const r = 1 + n * 0.35;
		x *= r; z *= r;
		const hf = ( y + 6 ) / height;
		y += fbm( x * 0.03 + seed, z * 0.03, 3 ) * height * 0.25 * hf;
		p.setXYZ( i, x, y, z );
		if ( y < 1.2 ) c.setRGB( 0.62, 0.55, 0.42 );
		else if ( y < height * 0.25 ) c.setRGB( 0.32, 0.30, 0.26 );
		else c.setRGB( 0.16 + n * 0.05, 0.27 + n * 0.08, 0.13 );
		colors.push( c.r, c.g, c.b );

	}

	geo.setAttribute( 'color', new THREE.Float32BufferAttribute( colors, 3 ) );
	geo.computeVertexNormals();
	const m = new THREE.Mesh( geo, mat( 'island', () => std( 0xffffff, { vertexColors: true } ) ) );
	m.receiveShadow = true;
	m.castShadow = true;
	return m;

}

/* ----------------------------------------------------------------------------
 *  CHARACTERS
 * -------------------------------------------------------------------------- */

const G = {};
function geo( key, make ) {

	if ( ! G[ key ] ) G[ key ] = make();
	return G[ key ];

}

const QING_COLORS = { yellow: 0xc9a227, white: 0xd8d4c8, red: 0x9e2a22, blue: 0x2c4a86 };

function limb( w, h, d ) {

	const g = new THREE.BoxGeometry( w, h, d );
	g.translate( 0, - h / 2, 0 );
	return g;

}

const SKINS = [ '#d9a982', '#c99470', '#b7805c' ];

/** Painted face (eyes, brows, mouth, beard) on the head sphere — no extra draw calls. */
function faceMaterial( tone, style ) {

	return mat( 'face' + tone + style, () => {

		const skin = SKINS[ tone ];
		const tex = canvasTexture( 256, 128, ( g, w, h ) => {

			g.fillStyle = skin; g.fillRect( 0, 0, w, h );
			const cx = w * 0.25, ey = 58; // +Z (front) of the sphere is at u = 0.25
			// soft cheek shading
			const grd = g.createRadialGradient( cx, 70, 4, cx, 70, 40 );
			grd.addColorStop( 0, 'rgba(255,190,160,0.25)' ); grd.addColorStop( 1, 'rgba(0,0,0,0)' );
			g.fillStyle = grd; g.fillRect( 0, 0, w, h );
			// shaved crown / hairline
			g.fillStyle = style === 'qing' ? 'rgba(60,40,30,0.35)' : '#1b1612';
			g.fillRect( 0, 0, w, style === 'qing' ? 26 : 34 );
			if ( style !== 'qing' ) {

				g.fillRect( cx + 34, 0, w, 64 ); g.fillRect( 0, 0, cx - 34, 64 ); // hair at back & sides

			}
			for ( const s of [ - 1, 1 ] ) {

				const x = cx + s * 11;
				// brow
				g.strokeStyle = '#1d1410'; g.lineWidth = 3.2; g.lineCap = 'round';
				g.beginPath(); g.moveTo( x - s * 5, ey - 9 ); g.quadraticCurveTo( x, ey - 12 - ( style === 'qing' ? 1 : 0 ), x + s * 6, ey - 8 ); g.stroke();
				// eye: almond shape, white + dark iris
				g.fillStyle = '#f3ece2';
				g.beginPath(); g.ellipse( x, ey, 5.2, 2.6, 0, 0, Math.PI * 2 ); g.fill();
				g.fillStyle = '#1a120c';
				g.beginPath(); g.arc( x + s * 0.4, ey, 2.2, 0, Math.PI * 2 ); g.fill();
				g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect( x - 0.5, ey - 1.6, 1.2, 1.2 );
				g.strokeStyle = 'rgba(40,20,10,0.8)'; g.lineWidth = 1.2;
				g.beginPath(); g.ellipse( x, ey, 5.2, 2.6, 0, Math.PI, Math.PI * 2 ); g.stroke();

			}

			// nose shadow & mouth
			g.fillStyle = 'rgba(90,50,30,0.35)'; g.fillRect( cx - 3, 70, 6, 2 );
			g.strokeStyle = '#7a3b2c'; g.lineWidth = 2.2;
			g.beginPath(); g.moveTo( cx - 6, 80 ); g.quadraticCurveTo( cx, 82, cx + 6, 80 ); g.stroke();
			// facial hair
			g.fillStyle = '#17110d';
			if ( style === 'qing' || style === 'joseonBeard' ) {

				g.beginPath(); g.moveTo( cx - 10, 79 ); g.quadraticCurveTo( cx, 72, cx + 10, 79 ); g.quadraticCurveTo( cx, 75, cx - 10, 79 ); g.fill();

			}

			if ( style === 'joseonBeard' ) {

				g.beginPath(); g.moveTo( cx - 7, 84 ); g.quadraticCurveTo( cx, 104, cx + 7, 84 ); g.fill();

			}

		} );
		return new THREE.MeshStandardNodeMaterial( { map: tex, roughness: 0.75 } );

	} );

}

/** Humanoid rig: returns { root, parts } with pivots for walk/attack animation. */
function humanoid( { robe, trim, hat, faceStyle = 'joseon' } ) {

	const root = new THREE.Group();
	const hips = new THREE.Group();
	hips.position.y = 0.88;
	root.add( hips );
	const legGeo = geo( 'leg', () => limb( 0.17, 0.86, 0.2 ) );
	const bootMat = materials.black;
	const legL = new THREE.Group(), legR = new THREE.Group();
	legL.position.x = 0.11; legR.position.x = - 0.11;
	mesh( legGeo, bootMat, 0, 0, 0, legL );
	mesh( legGeo, bootMat, 0, 0, 0, legR );
	hips.add( legL, legR );
	const torso = new THREE.Group();
	hips.add( torso );
	mesh( geo( 'skirt', () => new THREE.CylinderGeometry( 0.27, 0.36, 0.55, 8 ) ), robe, 0, - 0.12, 0, torso );
	mesh( geo( 'chest', () => new THREE.CylinderGeometry( 0.27, 0.24, 0.62, 8 ) ), robe, 0, 0.45, 0, torso );
	mesh( geo( 'belt', () => new THREE.CylinderGeometry( 0.275, 0.275, 0.09, 8 ) ), trim, 0, 0.16, 0, torso );
	const tone = Math.floor( Math.random() * SKINS.length );
	const skinMat = mat( 'skin' + tone, () => std( SKINS[ tone ], { flatShading: false, roughness: 0.75 } ) );
	const head = mesh( geo( 'head2', () => {

		const hg = new THREE.SphereGeometry( 0.15, 20, 14 );
		hg.scale( 0.92, 1.1, 1 );
		return hg;

	} ), faceMaterial( tone, faceStyle ), 0, 0.93, 0, torso );
	head.rotation.y = 0;
	mesh( geo( 'neck', () => new THREE.CylinderGeometry( 0.065, 0.075, 0.14, 8 ) ), skinMat, 0, 0.8, 0, torso );
	mesh( geo( 'nose', () => {

		const n = new THREE.ConeGeometry( 0.028, 0.07, 4 );
		n.rotateX( Math.PI / 2 + 0.5 );
		return n;

	} ), skinMat, 0, 0.92, 0.145, torso );
	for ( const sx of [ - 1, 1 ] ) {

		const ear = mesh( geo( 'ear', () => new THREE.SphereGeometry( 0.03, 6, 5 ) ), skinMat, sx * 0.137, 0.93, 0, torso );
		ear.scale.set( 0.5, 1.2, 0.9 );

	}

	if ( faceStyle === 'qing' ) {

		// 변발 (queue braid) hanging from the back of the head
		const q = mesh( geo( 'queue', () => {

			const c = new THREE.CylinderGeometry( 0.018, 0.03, 0.55, 6 );
			c.translate( 0, - 0.27, 0 );
			return c;

		} ), materials.black, 0, 0.95, - 0.13, torso );
		q.rotation.x = 0.15;

	}

	const armGeo = geo( 'arm', () => limb( 0.12, 0.62, 0.12 ) );
	const armL = new THREE.Group(), armR = new THREE.Group();
	armL.position.set( 0.33, 0.72, 0 ); armR.position.set( - 0.33, 0.72, 0 );
	mesh( armGeo, robe, 0, 0, 0, armL );
	mesh( armGeo, robe, 0, 0, 0, armR );
	torso.add( armL, armR );
	for ( const a of [ armL, armR ] ) {

		mesh( geo( 'cuff', () => new THREE.CylinderGeometry( 0.075, 0.07, 0.1, 8 ) ), trim, 0, - 0.58, 0, a );
		mesh( geo( 'hand', () => new THREE.SphereGeometry( 0.058, 8, 6 ) ), skinMat, 0, - 0.66, 0.01, a );

	}

	// shoulder pads (어깨 갑옷)
	for ( const sx of [ - 1, 1 ] ) {

		const pad = mesh( geo( 'pad', () => new THREE.SphereGeometry( 0.12, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2 ) ), trim, sx * 0.3, 0.7, 0, torso );
		pad.scale.set( 1, 0.6, 1.05 );

	}

	const hatG = new THREE.Group();
	hatG.position.y = 1.035;
	torso.add( hatG );
	hat( hatG );
	root.traverse( ( o ) => {

		if ( o.isMesh ) {

			o.castShadow = true;

		}

	} );
	return { root, hips, torso, legL, legR, armL, armR };

}

/** 청군 (Qing banner soldier). kind: 'spear' | 'bow' | 'ladder' */
export function qingSoldier( banner = 'blue', kind = 'spear' ) {

	const robe = mat( 'qrobe' + banner, () => std( QING_COLORS[ banner ] ) );
	const trim = mat( 'qtrim', () => std( 0x2a1c12 ) );
	const rig = humanoid( {
		robe, trim, faceStyle: 'qing', hat: ( h ) => {

			mesh( geo( 'qhelm', () => new THREE.SphereGeometry( 0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2 ) ), materials.iron, 0, - 0.04, 0, h );
			mesh( geo( 'qbrim', () => new THREE.CylinderGeometry( 0.2, 0.22, 0.04, 10 ) ), materials.iron, 0, - 0.04, 0, h );
			mesh( geo( 'qspike', () => new THREE.CylinderGeometry( 0.015, 0.025, 0.35, 5 ) ), materials.gold, 0, 0.3, 0, h );
			mesh( geo( 'qtassel', () => new THREE.ConeGeometry( 0.07, 0.14, 6 ) ), mat( 'qred', () => std( 0xb0201a ) ), 0, 0.12, 0, h );

		},
	} );
	if ( kind === 'spear' ) {

		const spear = new THREE.Group();
		mesh( geo( 'spearShaft', () => new THREE.CylinderGeometry( 0.025, 0.025, 2.6, 5 ) ), materials.darkWood, 0, 0, 0, spear );
		mesh( geo( 'spearTip', () => new THREE.ConeGeometry( 0.05, 0.3, 5 ) ), materials.iron, 0, 1.4, 0, spear );
		spear.position.set( 0, - 0.55, 0.1 );
		spear.rotation.x = 0.15;
		rig.armR.add( spear );

	} else if ( kind === 'bow' ) {

		const bow = mesh( geo( 'qbow', () => new THREE.TorusGeometry( 0.5, 0.02, 4, 12, Math.PI * 0.9 ) ), materials.darkWood, 0, - 0.6, 0.1, rig.armL );
		bow.rotation.set( 0, Math.PI / 2, Math.PI / 2 + 0.15 );

	} else if ( kind === 'ladder' ) {

		const ladder = new THREE.Group();
		for ( const x of [ - 0.25, 0.25 ] ) mesh( geo( 'lrail', () => new THREE.BoxGeometry( 0.06, 0.06, 7 ) ), materials.wood, x, 0, 0, ladder );
		for ( let i = 0; i < 12; i ++ ) mesh( geo( 'lrung', () => new THREE.BoxGeometry( 0.5, 0.04, 0.04 ) ), materials.wood, 0, 0, - 3.3 + i * 0.6, ladder );
		ladder.position.set( 0.55, 1.55, 0.4 );
		ladder.rotation.z = Math.PI / 2;
		ladder.rotation.y = Math.PI / 2;
		rig.root.add( ladder );
		rig.ladder = ladder;

	}

	// back banner (some soldiers)
	if ( Math.random() < 0.35 ) {

		const fm = mat( 'qflag' + banner, () => std( QING_COLORS[ banner ], { side: THREE.DoubleSide } ) );
		mesh( geo( 'bpole', () => new THREE.CylinderGeometry( 0.015, 0.015, 1.4, 4 ) ), materials.darkWood, 0, 0.9, - 0.25, rig.torso );
		const f = mesh( geo( 'bflag', () => {

			const s = new THREE.Shape();
			s.moveTo( 0, 0 ); s.lineTo( 0.55, - 0.22 ); s.lineTo( 0, - 0.5 );
			return new THREE.ShapeGeometry( s );

		} ), fm, 0, 1.6, - 0.25, rig.torso );
		f.rotation.y = Math.PI / 2;

	}

	rig.kind = kind;
	return rig;

}

/** 청 기병 (horse archer). */
export function qingCavalry( banner = 'red' ) {

	const root = new THREE.Group();
	const horseMat = mat( 'horse' + ( Math.random() < 0.5 ? 'a' : 'b' ), () => std( Math.random() < 0.5 ? 0x4a2e1c : 0x6b4a32 ) );
	const horse = new THREE.Group();
	root.add( horse );
	mesh( geo( 'hbody', () => new THREE.BoxGeometry( 0.62, 0.7, 1.75 ) ), horseMat, 0, 1.3, 0, horse );
	const neck = mesh( geo( 'hneck', () => new THREE.BoxGeometry( 0.32, 0.9, 0.42 ) ), horseMat, 0, 1.75, 0.85, horse );
	neck.rotation.x = 0.6;
	const headM = mesh( geo( 'hhead', () => new THREE.BoxGeometry( 0.26, 0.3, 0.7 ) ), horseMat, 0, 2.1, 1.25, horse );
	headM.rotation.x = 0.5;
	mesh( geo( 'hmane', () => new THREE.BoxGeometry( 0.08, 0.8, 0.3 ) ), materials.black, 0, 1.95, 0.7, horse ).rotation.x = 0.6;
	const tail = mesh( geo( 'htail', () => new THREE.BoxGeometry( 0.1, 0.8, 0.12 ) ), materials.black, 0, 1.2, - 0.95, horse );
	tail.rotation.x = - 0.4;
	mesh( geo( 'saddle', () => new THREE.BoxGeometry( 0.66, 0.12, 0.6 ) ), mat( 'qred', () => std( 0xb0201a ) ), 0, 1.68, - 0.05, horse );
	const legs = [];
	const hl = geo( 'hleg', () => limb( 0.14, 1.0, 0.16 ) );
	for ( const [ x, z ] of [ [ 0.2, 0.7 ], [ - 0.2, 0.7 ], [ 0.2, - 0.7 ], [ - 0.2, - 0.7 ] ] ) {

		const lg = new THREE.Group();
		lg.position.set( x, 1.0, z );
		mesh( hl, horseMat, 0, 0, 0, lg );
		horse.add( lg );
		legs.push( lg );

	}

	const rider = qingSoldier( banner, 'bow' );
	rider.root.position.set( 0, 0.85, - 0.05 );
	rider.legL.rotation.set( - 1.2, 0, - 0.5 );
	rider.legR.rotation.set( - 1.2, 0, 0.5 );
	root.add( rider.root );
	root.traverse( ( o ) => {

		if ( o.isMesh ) o.castShadow = true;

	} );
	return { root, horse, legs, rider, tail };

}

/** 조선 군사 (Joseon defender on the wall). */
export function joseonSoldier() {

	const robe = mat( 'jrobe' + ( Math.random() < 0.5 ? 'r' : 'b' ), () => std( Math.random() < 0.5 ? 0x7d1f1a : 0x24375e ) );
	const rig = humanoid( {
		robe, trim: materials.black, faceStyle: Math.random() < 0.5 ? 'joseonBeard' : 'joseon', hat: ( h ) => {

			mesh( geo( 'jbrim', () => new THREE.CylinderGeometry( 0.34, 0.34, 0.03, 14 ) ), materials.black, 0, 0, 0, h );
			mesh( geo( 'jdome', () => new THREE.SphereGeometry( 0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2 ) ), materials.black, 0, 0, 0, h );
			mesh( geo( 'jfeather', () => new THREE.ConeGeometry( 0.04, 0.3, 4 ) ), mat( 'jfeat', () => std( 0xc9a227 ) ), 0, 0.2, 0, h );

		},
	} );
	const bow = mesh( geo( 'jbow', () => new THREE.TorusGeometry( 0.48, 0.022, 4, 14, Math.PI * 0.95 ) ), materials.darkWood, 0, - 0.6, 0.1, rig.armL );
	bow.rotation.set( 0, Math.PI / 2, Math.PI / 2 + 0.1 );
	return rig;

}

/** 홍이포 (red-barbarian cannon) on wooden carriage. */
export function hongipo() {

	const g = new THREE.Group();
	const barrel = new THREE.Group();
	barrel.position.set( 0, 1.0, 0 );
	g.add( barrel );
	const b = mesh( new THREE.CylinderGeometry( 0.22, 0.34, 3.2, 12 ), materials.bronze, 0, 0, 0.6, barrel );
	b.rotation.x = Math.PI / 2;
	for ( const z of [ - 0.6, 0.4, 1.4, 2.1 ] ) {

		const r = mesh( new THREE.TorusGeometry( 0.3 - z * 0.03, 0.05, 6, 14 ), materials.bronze, 0, 0, z, barrel );
		r.rotation.y = 0;

	}

	barrel.rotation.x = - 0.18;
	mesh( new THREE.BoxGeometry( 0.9, 0.35, 2.4 ), materials.wood, 0, 0.6, - 0.2, g );
	for ( const x of [ - 0.55, 0.55 ] ) {

		const w = mesh( new THREE.CylinderGeometry( 0.5, 0.5, 0.14, 12 ), materials.darkWood, x, 0.5, 0.3, g );
		w.rotation.z = Math.PI / 2;

	}

	g.userData.muzzle = new THREE.Object3D();
	g.userData.muzzle.position.set( 0, 0, 2.3 );
	barrel.add( g.userData.muzzle );
	g.traverse( ( o ) => {

		if ( o.isMesh ) o.castShadow = true;

	} );
	return g;

}

/** Snowy pine tree geometry (merged, vertex coloured). */
export function pineGeometry() {

	const parts = [];
	const add = ( gg, color ) => {

		const c = new THREE.Color( color );
		const n = gg.attributes.position.count;
		const arr = new Float32Array( n * 3 );
		for ( let i = 0; i < n; i ++ ) {

			arr[ i * 3 ] = c.r; arr[ i * 3 + 1 ] = c.g; arr[ i * 3 + 2 ] = c.b;

		}

		gg.setAttribute( 'color', new THREE.BufferAttribute( arr, 3 ) );
		parts.push( gg.toNonIndexed ? gg.index ? gg.toNonIndexed() : gg : gg );

	};

	const trunk = new THREE.CylinderGeometry( 0.25, 0.35, 3, 6 );
	trunk.translate( 0, 1.5, 0 );
	add( trunk, 0x3b2a1e );
	[ [ 3.2, 4, 2.5 ], [ 2.5, 3.4, 4.6 ], [ 1.7, 2.8, 6.5 ] ].forEach( ( [ r, h, y ] ) => {

		const cone = new THREE.ConeGeometry( r, h, 7 );
		cone.translate( 0, y, 0 );
		add( cone, 0x1d3324 );
		const cap = new THREE.ConeGeometry( r * 0.72, h * 0.45, 7 );
		cap.translate( 0, y + h * 0.3, 0 );
		add( cap, 0xe9eef5 );

	} );
	// manual merge (avoid extra imports)
	let total = 0;
	for ( const p of parts ) total += p.attributes.position.count;
	const pos = new Float32Array( total * 3 ), col = new Float32Array( total * 3 );
	let o = 0;
	for ( const p of parts ) {

		pos.set( p.attributes.position.array, o * 3 );
		col.set( p.attributes.color.array, o * 3 );
		o += p.attributes.position.count;

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	g.setAttribute( 'color', new THREE.BufferAttribute( col, 3 ) );
	g.computeVertexNormals();
	return g;

}


/** 피란민 — white-robed commoner (topknot or headscarf) */
export function villager() {

	const woman = Math.random() < 0.45;
	const robe = mat( 'vrobe' + ( woman ? 'w' : 'm' ), () => std( woman ? 0xe6dccb : 0xdcd6c6 ) );
	const trim = mat( 'vtrim', () => std( 0x9d8a6a ) );
	const rig = humanoid( {
		robe, trim, faceStyle: woman || Math.random() < 0.5 ? 'joseon' : 'joseonBeard', hat: ( h ) => {

			if ( woman ) {

				const scarf = mesh( geo( 'vscarf', () => new THREE.SphereGeometry( 0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62 ) ), mat( 'vscarfm', () => std( 0xb8ad97 ) ), 0, - 0.12, - 0.01, h );
				scarf.scale.set( 1, 1.15, 1.08 );

			} else {

				mesh( geo( 'vtopknot', () => new THREE.SphereGeometry( 0.06, 8, 6 ) ), materials.black, 0, - 0.02, - 0.02, h );
				mesh( geo( 'vband', () => new THREE.TorusGeometry( 0.145, 0.018, 4, 14 ) ), materials.black, 0, - 0.08, 0, h ).rotation.x = Math.PI / 2;

			}

		},
	} );
	return rig;

}

/** 뗏목 — refugee raft with waving villagers */
export function refugeeRaft( n = 3 ) {

	const root = new THREE.Group();
	const logMat = materials.darkWood;
	const logGeo = geo( 'raftLog', () => {

		const c = new THREE.CylinderGeometry( 0.28, 0.28, 6.2, 8 );
		c.rotateX( Math.PI / 2 );
		return c;

	} );
	for ( let i = 0; i < 7; i ++ ) mesh( logGeo, logMat, ( i - 3 ) * 0.56, 0, ( Math.random() - 0.5 ) * 0.5, root );
	for ( const z of [ - 2.2, 0, 2.2 ] ) mesh( geo( 'raftBar', () => new THREE.BoxGeometry( 4.2, 0.14, 0.22 ) ), logMat, 0, 0.3, z, root );
	// bundles & a little mast with a white cloth for signalling
	mesh( geo( 'raftBundle', () => new THREE.BoxGeometry( 0.8, 0.5, 0.7 ) ), mat( 'bundle', () => std( 0x8a7656 ) ), 1.1, 0.55, - 2.0, root );
	mesh( geo( 'raftMast', () => new THREE.CylinderGeometry( 0.05, 0.06, 3.2, 6 ) ), logMat, - 1.4, 1.9, - 2.3, root );
	const cloth = mesh( geo( 'raftCloth', () => new THREE.PlaneGeometry( 1.1, 0.8 ) ), mat( 'raftClothM', () => std( 0xf2ede0, { side: THREE.DoubleSide } ) ), - 0.85, 3.0, - 2.3, root );
	const people = [];
	for ( let i = 0; i < n; i ++ ) {

		const v = villager();
		v.root.position.set( ( i - ( n - 1 ) / 2 ) * 1.2, 0.36, 0.6 + ( i % 2 ) * 0.9 );
		v.root.rotation.y = ( Math.random() - 0.5 ) * 1.2;
		root.add( v.root );
		people.push( v );

	}

	root.traverse( ( o ) => {

		if ( o.isMesh ) o.castShadow = true;

	} );
	root.userData = { people, cloth };
	return root;

}

export { std, mesh, mat };
