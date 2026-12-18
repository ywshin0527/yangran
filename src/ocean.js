import * as THREE from 'three/webgpu';
import {
	float, vec3, vec2, uniform, positionGeometry, positionWorld, cameraPosition, varying,
	sin, cos, normalize, cross, dot, max, pow, mix, clamp, reflect, smoothstep, mx_noise_vec3, mx_noise_float,
} from 'three/tsl';

/**
 * Gerstner-wave ocean, evaluated on the GPU with TSL. The exact same wave set is
 * evaluated on the CPU (heightAt) so ships float on the rendered surface.
 */
const WAVES = [
	{ dir: [ 1, 0.25 ], steep: 0.13, len: 72 },
	{ dir: [ 0.35, 1 ], steep: 0.11, len: 39 },
	{ dir: [ - 0.6, 0.8 ], steep: 0.09, len: 21 },
	{ dir: [ 0.85, - 0.5 ], steep: 0.07, len: 12.5 },
	{ dir: [ - 0.2, - 1 ], steep: 0.05, len: 7.5 },
].map( ( w ) => {

	const l = Math.hypot( w.dir[ 0 ], w.dir[ 1 ] );
	const k = 2 * Math.PI / w.len;
	return { dx: w.dir[ 0 ] / l, dz: w.dir[ 1 ] / l, steep: w.steep, k, c: Math.sqrt( 9.8 / k ), a: w.steep / k };

} );

export class Ocean {

	constructor( scene, { size = 2400, segments = 320, deep = 0x0b2a3a, shallow = 0x1f6f78, horizon = 0xb8cbd6, zenith = 0x4f7ea8, sunDir = new THREE.Vector3( 0.3, 0.4, - 0.8 ), amplitude = 1 } = {} ) {

		this.time = 0;
		this.amp = amplitude;
		this.uTime = uniform( 0 );
		this.uAmp = uniform( amplitude );
		this.uSunDir = uniform( sunDir.clone().normalize() );
		this.uDeep = uniform( new THREE.Color( deep ) );
		this.uShallow = uniform( new THREE.Color( shallow ) );
		this.uHorizon = uniform( new THREE.Color( horizon ) );
		this.uZenith = uniform( new THREE.Color( zenith ) );

		const geo = new THREE.PlaneGeometry( size, size, segments, segments );
		geo.rotateX( - Math.PI / 2 );

		const p = positionGeometry;
		let ox = float( 0 ), oy = float( 0 ), oz = float( 0 );
		let tx = float( 1 ), ty = float( 0 ), tz = float( 0 );
		let bx = float( 0 ), by = float( 0 ), bz = float( 1 );
		for ( const w of WAVES ) {

			const f = p.x.mul( w.dx ).add( p.z.mul( w.dz ) ).sub( this.uTime.mul( w.c ) ).mul( w.k );
			const sf = sin( f ), cf = cos( f );
			const a = this.uAmp.mul( w.a ), s = this.uAmp.mul( w.steep );
			ox = ox.add( cf.mul( a ).mul( w.dx ) );
			oy = oy.add( sf.mul( a ) );
			oz = oz.add( cf.mul( a ).mul( w.dz ) );
			tx = tx.sub( sf.mul( s ).mul( w.dx * w.dx ) );
			ty = ty.add( cf.mul( s ).mul( w.dx ) );
			tz = tz.sub( sf.mul( s ).mul( w.dx * w.dz ) );
			bx = bx.sub( sf.mul( s ).mul( w.dx * w.dz ) );
			by = by.add( cf.mul( s ).mul( w.dz ) );
			bz = bz.sub( sf.mul( s ).mul( w.dz * w.dz ) );

		}

		const normal = normalize( cross( vec3( bx, by, bz ), vec3( tx, ty, tz ) ) );
		const vNormal = varying( normal, 'vOceanNormal' );
		const vHeight = varying( oy, 'vOceanHeight' );

		const material = new THREE.MeshBasicNodeMaterial();
		material.positionNode = p.add( vec3( ox, oy, oz ) );

		// fine ripples (fragment-level detail normal)
		const rp = positionWorld.xz;
		const ripple = mx_noise_vec3( vec3( rp.mul( 0.18 ), this.uTime.mul( 0.6 ) ) ).mul( 0.16 )
			.add( mx_noise_vec3( vec3( rp.mul( 0.7 ), this.uTime.mul( 1.3 ) ) ).mul( 0.07 ) );
		const N = normalize( vNormal.add( vec3( ripple.x, 0, ripple.z ) ) );
		const V = normalize( cameraPosition.sub( positionWorld ) );
		const NdV = max( dot( N, V ), 0.0 );
		const fresnel = float( 0.02 ).add( pow( float( 1 ).sub( NdV ), 5 ).mul( 0.98 ) );
		const R = reflect( V.negate(), N );
		const sky = mix( this.uHorizon, this.uZenith, pow( clamp( R.y, 0, 1 ), 0.6 ) );
		const L = this.uSunDir;
		const spec = pow( max( dot( R, L ), 0 ), 600 ).mul( 40 ).add( pow( max( dot( R, L ), 0 ), 60 ).mul( 0.6 ) );
		// sub-surface scattering on wave crests facing the sun
		const sss = smoothstep( - 0.5, 1.6, vHeight ).mul( max( dot( V.negate(), L ), 0 ).add( 0.25 ) );
		const body = mix( this.uDeep, this.uShallow, clamp( sss, 0, 1 ) );
		const diffuse = body.mul( max( dot( N, L ), 0 ).mul( 0.5 ).add( 0.55 ) );
		let col = mix( diffuse, sky, clamp( fresnel, 0, 1 ) ).add( vec3( 1.0, 0.92, 0.75 ).mul( spec ) );
		// foam on crests
		const foamNoise = mx_noise_float( rp.mul( 0.35 ).add( vec2( this.uTime.mul( 0.2 ), 0 ) ) ).mul( 0.5 ).add( 0.5 );
		const foam = smoothstep( 1.05, 1.9, vHeight.div( this.uAmp.max( 0.01 ) ).add( foamNoise.mul( 0.9 ) ) );
		col = mix( col, vec3( 0.85, 0.9, 0.92 ), foam.mul( 0.75 ) );
		material.colorNode = col;

		this.mesh = new THREE.Mesh( geo, material );
		this.mesh.frustumCulled = false;
		this.mesh.receiveShadow = false;
		scene.add( this.mesh );

	}

	update( dt ) {

		this.time += dt;
		this.uTime.value = this.time;
		this.uAmp.value = this.amp;

	}

	/** CPU-side surface height (approximation ignoring horizontal displacement). */
	heightAt( x, z ) {

		let y = 0;
		for ( const w of WAVES ) {

			const f = w.k * ( x * w.dx + z * w.dz - w.c * this.time );
			y += Math.sin( f ) * w.a * this.amp;

		}

		return y;

	}

}
