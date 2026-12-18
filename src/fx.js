import * as THREE from 'three/webgpu';
import { normalView, abs, pow, float } from 'three/tsl';

/** Small deterministic value-noise / fbm for terrain + islands (JS side). */
export function hash2( x, y ) {

	const s = Math.sin( x * 127.1 + y * 311.7 ) * 43758.5453123;
	return s - Math.floor( s );

}

export function noise2( x, y ) {

	const ix = Math.floor( x ), iy = Math.floor( y );
	const fx = x - ix, fy = y - iy;
	const ux = fx * fx * ( 3 - 2 * fx ), uy = fy * fy * ( 3 - 2 * fy );
	const a = hash2( ix, iy ), b = hash2( ix + 1, iy ), c = hash2( ix, iy + 1 ), d = hash2( ix + 1, iy + 1 );
	return ( a + ( b - a ) * ux + ( c - a ) * uy + ( a - b - c + d ) * ux * uy ) * 2 - 1;

}

export function fbm( x, y, oct = 4 ) {

	let v = 0, amp = 0.5, f = 1;
	for ( let i = 0; i < oct; i ++ ) {

		v += noise2( x * f, y * f ) * amp;
		f *= 2.03; amp *= 0.5;

	}

	return v;

}

export const rand = ( a, b ) => a + Math.random() * ( b - a );
export const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );
export const lerp = ( a, b, t ) => a + ( b - a ) * t;
export function angleDiff( a, b ) {

	let d = b - a;
	while ( d > Math.PI ) d -= Math.PI * 2;
	while ( d < - Math.PI ) d += Math.PI * 2;
	return d;

}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Pooled particle system on a single InstancedMesh (one draw call per kind).
 * Colors may exceed 1.0 so fire/flash feed the bloom pass.
 */
export class Particles {

	constructor( scene, { max = 2000, geometry, material } ) {

		this.max = max;
		this.mesh = new THREE.InstancedMesh( geometry, material, max );
		this.mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
		this.mesh.instanceColor = new THREE.InstancedBufferAttribute( new Float32Array( max * 3 ), 3 );
		this.mesh.instanceColor.setUsage( THREE.DynamicDrawUsage );
		this.mesh.frustumCulled = false;
		this.mesh.count = 0;
		scene.add( this.mesh );
		this.list = [];

	}

	spawn( p ) {

		if ( this.list.length >= this.max ) this.list.shift();
		p.age = 0;
		p.vel = p.vel || new THREE.Vector3();
		p.gravity = p.gravity ?? 0;
		p.drag = p.drag ?? 0.5;
		p.size0 = p.size0 ?? 1;
		p.size1 = p.size1 ?? p.size0;
		p.color0 = p.color0 || [ 1, 1, 1 ];
		p.color1 = p.color1 || p.color0;
		p.rot = Math.random() * Math.PI * 2;
		this.list.push( p );
		return p;

	}

	update( dt ) {

		let n = 0;
		const keep = [];
		for ( const p of this.list ) {

			p.age += dt;
			if ( p.age >= p.life ) continue;
			keep.push( p );
			p.vel.y -= p.gravity * dt;
			p.vel.multiplyScalar( Math.exp( - p.drag * dt ) );
			p.pos.addScaledVector( p.vel, dt );
			if ( p.floor !== undefined && p.pos.y < p.floor ) {

				p.pos.y = p.floor; p.vel.set( 0, 0, 0 );

			}

			const t = p.age / p.life;
			const s = p.size0 + ( p.size1 - p.size0 ) * ( p.ease ? Math.sin( t * Math.PI ) : t );
			_q.setFromAxisAngle( THREE.Object3D.DEFAULT_UP, p.rot + p.age );
			_s.set( s, s * ( p.squash || 1 ), s );
			_m.compose( p.pos, _q, _s );
			this.mesh.setMatrixAt( n, _m );
			_c.setRGB(
				p.color0[ 0 ] + ( p.color1[ 0 ] - p.color0[ 0 ] ) * t,
				p.color0[ 1 ] + ( p.color1[ 1 ] - p.color0[ 1 ] ) * t,
				p.color0[ 2 ] + ( p.color1[ 2 ] - p.color0[ 2 ] ) * t );
			this.mesh.setColorAt( n, _c );
			n ++;

		}

		this.list = keep;
		this.mesh.count = n;
		this.mesh.instanceMatrix.needsUpdate = true;
		this.mesh.instanceColor.needsUpdate = true;

	}

	clear() {

		this.list.length = 0;
		this.mesh.count = 0;

	}

}

/** Fire (emissive, bloom), smoke (lit, translucent) and white splash/snow-puff pools. */
export class FX {

	constructor( scene ) {

		// soft-edged volumetric puffs: alpha falls off toward silhouette (view-space normal)
		const facing = abs( normalView.z );
		const fireMat = new THREE.MeshBasicNodeMaterial( { color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } );
		fireMat.opacityNode = pow( facing, float( 1.6 ) );
		fireMat.fog = false;
		this.fire = new Particles( scene, { max: 1500, geometry: new THREE.IcosahedronGeometry( 0.5, 2 ), material: fireMat } );

		const smokeMat = new THREE.MeshStandardNodeMaterial( { color: 0xffffff, roughness: 1, transparent: true, depthWrite: false } );
		smokeMat.opacityNode = pow( facing, float( 2.2 ) ).mul( 0.62 );
		this.smoke = new Particles( scene, { max: 1500, geometry: new THREE.IcosahedronGeometry( 0.5, 2 ), material: smokeMat } );

		const splashMat = new THREE.MeshStandardNodeMaterial( { color: 0xffffff, roughness: 0.6, flatShading: true } );
		this.splash = new Particles( scene, { max: 2500, geometry: new THREE.IcosahedronGeometry( 0.5, 0 ), material: splashMat } );

		this.pools = [ this.fire, this.smoke, this.splash ];

	}

	update( dt ) {

		for ( const p of this.pools ) p.update( dt );

	}

	clear() {

		for ( const p of this.pools ) p.clear();

	}

	muzzle( pos, dir, scale = 1 ) {

		for ( let i = 0; i < 10; i ++ ) {

			const v = dir.clone().multiplyScalar( rand( 6, 22 ) * scale ).add( new THREE.Vector3( rand( - 2, 2 ), rand( - 1, 2 ), rand( - 2, 2 ) ) );
			this.fire.spawn( { pos: pos.clone(), vel: v, life: rand( 0.12, 0.3 ), size0: 1.4 * scale, size1: 0.2, color0: [ 9, 5, 1.6 ], color1: [ 3, 0.8, 0.1 ], drag: 6 } );

		}

		for ( let i = 0; i < 14; i ++ ) {

			const v = dir.clone().multiplyScalar( rand( 2, 10 ) * scale ).add( new THREE.Vector3( rand( - 1.5, 1.5 ), rand( 0, 2.5 ), rand( - 1.5, 1.5 ) ) );
			const g = rand( 0.65, 0.85 );
			this.smoke.spawn( { pos: pos.clone(), vel: v, life: rand( 1.8, 3.6 ), size0: 1.0 * scale, size1: 4.5 * scale, color0: [ g, g, g ], color1: [ g * 0.9, g * 0.9, g * 0.95 ], drag: 1.6, gravity: - 0.6 } );

		}

	}

	explosion( pos, scale = 1 ) {

		for ( let i = 0; i < 26; i ++ ) {

			const v = new THREE.Vector3( rand( - 1, 1 ), rand( 0.2, 1.4 ), rand( - 1, 1 ) ).normalize().multiplyScalar( rand( 4, 16 ) * scale );
			this.fire.spawn( { pos: pos.clone(), vel: v, life: rand( 0.3, 0.75 ), size0: rand( 1.5, 3 ) * scale, size1: 0.2, color0: [ 10, 5, 1.2 ], color1: [ 2.5, 0.5, 0.05 ], drag: 3.5, gravity: 2 } );

		}

		for ( let i = 0; i < 12; i ++ ) {

			// flying sparks / debris
			const v = new THREE.Vector3( rand( - 1, 1 ), rand( 0.6, 1.6 ), rand( - 1, 1 ) ).normalize().multiplyScalar( rand( 10, 22 ) * scale );
			this.fire.spawn( { pos: pos.clone(), vel: v, life: rand( 0.6, 1.3 ), size0: 0.35 * scale, size1: 0.1, color0: [ 8, 4, 1 ], color1: [ 2, 0.4, 0 ], drag: 0.6, gravity: 18 } );

		}

		for ( let i = 0; i < 18; i ++ ) {

			const v = new THREE.Vector3( rand( - 1, 1 ), rand( 0.3, 1.5 ), rand( - 1, 1 ) ).normalize().multiplyScalar( rand( 1, 6 ) * scale );
			const g = rand( 0.18, 0.4 );
			this.smoke.spawn( { pos: pos.clone(), vel: v, life: rand( 2.5, 5 ), size0: 2 * scale, size1: 7 * scale, color0: [ g, g * 0.95, g * 0.9 ], color1: [ 0.55, 0.55, 0.56 ], drag: 1.2, gravity: - 1.2 } );

		}

	}

	waterSplash( pos, scale = 1 ) {

		for ( let i = 0; i < 22; i ++ ) {

			const v = new THREE.Vector3( rand( - 1, 1 ) * 2.5, rand( 8, 16 ), rand( - 1, 1 ) * 2.5 ).multiplyScalar( scale );
			this.splash.spawn( { pos: pos.clone(), vel: v, life: rand( 0.8, 1.4 ), size0: rand( 0.5, 1.1 ) * scale, size1: 0.1, color0: [ 0.95, 0.98, 1 ], color1: [ 0.7, 0.8, 0.85 ], drag: 0.4, gravity: 22 } );

		}

		for ( let i = 0; i < 10; i ++ ) {

			const a = Math.random() * Math.PI * 2;
			const v = new THREE.Vector3( Math.cos( a ) * 3, 0.5, Math.sin( a ) * 3 ).multiplyScalar( scale );
			this.splash.spawn( { pos: pos.clone(), vel: v, life: 1.6, size0: 1.2 * scale, size1: 0.2, squash: 0.25, color0: [ 0.9, 0.95, 1 ], color1: [ 0.6, 0.7, 0.75 ], drag: 1.5 } );

		}

	}

	snowPuff( pos, scale = 1 ) {

		for ( let i = 0; i < 12; i ++ ) {

			const v = new THREE.Vector3( rand( - 1, 1 ) * 3, rand( 2, 6 ), rand( - 1, 1 ) * 3 ).multiplyScalar( scale );
			this.splash.spawn( { pos: pos.clone(), vel: v, life: rand( 0.6, 1.2 ), size0: rand( 0.3, 0.7 ) * scale, size1: 0.05, color0: [ 1, 1, 1 ], color1: [ 0.85, 0.88, 0.95 ], drag: 2, gravity: 9 } );

		}

	}

	blood( pos ) {

		for ( let i = 0; i < 6; i ++ ) {

			const v = new THREE.Vector3( rand( - 2, 2 ), rand( 1, 3 ), rand( - 2, 2 ) );
			this.splash.spawn( { pos: pos.clone(), vel: v, life: 0.5, size0: 0.18, size1: 0.05, color0: [ 0.45, 0.02, 0.02 ], drag: 1, gravity: 12 } );

		}

	}

	wake( pos, vel ) {

		this.splash.spawn( { pos: pos.clone(), vel, life: 2.2, size0: 0.8, size1: 2.6, squash: 0.15, color0: [ 0.92, 0.96, 1 ], color1: [ 0.35, 0.55, 0.6 ], drag: 1.2 } );

	}

	trail( pos, hot = true ) {

		if ( hot ) this.fire.spawn( { pos: pos.clone(), vel: new THREE.Vector3( rand( - .5, .5 ), rand( - .5, .5 ), rand( - .5, .5 ) ), life: 0.25, size0: 0.7, size1: 0.1, color0: [ 10, 5, 1.5 ], color1: [ 3, 0.6, 0.1 ], drag: 2 } );
		const g = rand( 0.6, 0.8 );
		this.smoke.spawn( { pos: pos.clone(), vel: new THREE.Vector3( 0, 0.6, 0 ), life: rand( 1, 2 ), size0: 0.5, size1: 1.8, color0: [ g, g, g ], drag: 1 } );

	}

}

/** Canvas-generated textures (no external assets). */
export function canvasTexture( w, h, draw, { repeat = null, srgb = true } = {} ) {

	const c = document.createElement( 'canvas' );
	c.width = w; c.height = h;
	const g = c.getContext( '2d' );
	draw( g, w, h );
	const t = new THREE.CanvasTexture( c );
	if ( srgb ) t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	if ( repeat ) {

		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.repeat.set( repeat[ 0 ], repeat[ 1 ] );

	}

	return t;

}
