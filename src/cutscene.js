import * as THREE from 'three/webgpu';

const $ = ( id ) => document.getElementById( id );
export const ease = ( u ) => u * u * ( 3 - 2 * u );
export const lerpV = ( a, b, u ) => new THREE.Vector3().lerpVectors( a, b, u );
export const V = ( x, y, z ) => new THREE.Vector3( x, y, z );

/**
 * In-engine animated story: a list of camera shots with narration (typewriter
 * subtitles), letterbox bars, cross-fades and optional title cards.
 * shot = { dur, text, title?: [main, sub], onStart?(), cam(u, camera) }
 */
export class Cutscene {

	constructor( camera, shots, { onEnd = () => {}, sound = null } = {} ) {

		this.camera = camera;
		this.shots = shots;
		this.onEnd = onEnd;
		this.sound = sound;
		this.i = - 1;
		this.t = 0;
		this.done = false;
		this.el = $( 'cine' );
		this.el.classList.remove( 'hidden', 'out' );
		$( 'cineTitle' ).classList.remove( 'on' );
		$( 'cineSkip' ).onclick = () => this.skip();
		this.next();

	}

	next() {

		this.i ++;
		if ( this.i >= this.shots.length ) return this.finish();
		const s = this.shots[ this.i ];
		this.t = 0;
		this.text = s.text || '';
		$( 'cineSub' ).textContent = '';
		const title = $( 'cineTitle' );
		title.classList.remove( 'on' );
		this.titleShown = false;
		const map = $( 'mapStory' );
		if ( map && ! s.noFade ) map.classList.remove( 'on' );
		if ( s.onStart ) s.onStart();
		if ( this.sound && this.i > 0 ) this.sound.drum( false, 0, 0.5 );

	}

	update( dt ) {

		if ( this.done ) return;
		const s = this.shots[ this.i ];
		this.t += dt;
		const u = Math.min( 1, this.t / s.dur );
		s.cam( ease( u ), this.camera, u );

		// typewriter narration
		const n = Math.min( this.text.length, Math.floor( this.t * 24 ) );
		const sub = $( 'cineSub' );
		if ( sub.textContent.length !== n ) sub.textContent = this.text.slice( 0, n );

		if ( s.title && ! this.titleShown && u > ( s.titleAt ?? 0.35 ) ) {

			this.titleShown = true;
			$( 'cineTitleMain' ).textContent = s.title[ 0 ];
			$( 'cineTitleSub' ).textContent = s.title[ 1 ] || '';
			$( 'cineTitle' ).classList.add( 'on' );
			if ( this.sound ) this.sound.gong();

		}

		// fade to black at shot edges
		const edge = 0.45;
		const prev = this.shots[ this.i - 1 ], nxt = this.shots[ this.i + 1 ];
		const fin = prev && prev.noFade && s.noFade ? 0 : Math.max( 0, 1 - this.t / edge );
		const fout = nxt && ! ( nxt.noFade && s.noFade ) ? Math.max( 0, 1 - ( s.dur - this.t ) / edge ) : 0;
		$( 'cineFade' ).style.opacity = Math.max( fin, fout );

		if ( this.t >= s.dur ) this.next();

	}

	skip() {

		if ( ! this.done ) this.finish();

	}

	finish() {

		if ( this.done ) return;
		this.done = true;
		$( 'cineFade' ).style.opacity = 0;
		this.el.classList.add( 'out' );
		const map = $( 'mapStory' );
		setTimeout( () => {

			this.el.classList.add( 'hidden' );
			$( 'cineTitle' ).classList.remove( 'on' );
			if ( map ) map.classList.remove( 'on' );

		}, 600 );
		this.onEnd();

	}

}
