import * as THREE from 'three/webgpu';
import { pass, screenUV, float, vec3, smoothstep, length } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/**
 * Renderer bootstrap: WebGPU first (three/webgpu automatically falls back to
 * a WebGL2 backend when navigator.gpu is unavailable).
 */
export class Engine {

	constructor( canvas ) {

		this.canvas = canvas;
		const forceWebGL = new URLSearchParams( location.search ).has( 'webgl' );
		this.renderer = new THREE.WebGPURenderer( { canvas, antialias: true, powerPreference: 'high-performance', forceWebGL } );
		this.renderer.setPixelRatio( Math.min( window.devicePixelRatio, matchMedia( '(pointer: coarse)' ).matches ? 1.5 : 2 ) );
		this.renderer.setSize( window.innerWidth, window.innerHeight );
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 0.62;
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = THREE.PCFShadowMap;

		this.pipeline = null;
		this.scene = null;
		this.camera = null;
		this.shake = 0;

		window.addEventListener( 'resize', () => this.onResize() );

	}

	async init() {

		await this.renderer.init();
		const backend = this.renderer.backend;
		this.isWebGPU = backend && backend.isWebGPUBackend === true;
		return this.isWebGPU;

	}

	/** Set the active scene/camera and build a post-processing chain for it. */
	setView( scene, camera, { bloomStrength = 0.55, bloomRadius = 0.45, bloomThreshold = 0.82, vignette = 0.55 } = {} ) {

		if ( this.pipeline ) this.pipeline.dispose();

		this.scene = scene;
		this.camera = camera;
		this.onResize();

		const scenePass = pass( scene, camera );
		const color = scenePass.getTextureNode( 'output' );
		const bloomPass = bloom( color, bloomStrength, bloomRadius, bloomThreshold );

		// vignette: darken corners for a cinematic frame
		const d = length( screenUV.sub( 0.5 ).mul( vec3( 1.25, 1.0, 0 ).xy ) );
		const vig = float( 1 ).sub( smoothstep( 0.35, 0.95, d ).mul( vignette ) );

		this.pipeline = new THREE.RenderPipeline( this.renderer );
		this.pipeline.outputNode = color.add( bloomPass ).mul( vig );
		this.bloomPass = bloomPass;

	}

	onResize() {

		const w = window.innerWidth, h = window.innerHeight;
		this.renderer.setSize( w, h );
		if ( this.camera ) {

			this.camera.aspect = w / h;
			this.camera.updateProjectionMatrix();

		}

	}

	addShake( amount ) {

		this.shake = Math.min( 1.5, this.shake + amount );

	}

	render( dt ) {

		if ( ! this.pipeline ) return;
		let ox = 0, oy = 0;
		if ( this.shake > 0.001 ) {

			ox = ( Math.random() - 0.5 ) * this.shake * 0.6;
			oy = ( Math.random() - 0.5 ) * this.shake * 0.6;
			this.camera.position.x += ox;
			this.camera.position.y += oy;
			this.shake *= Math.exp( - dt * 6 );

		}

		this.pipeline.render();
		this.camera.position.x -= ox;
		this.camera.position.y -= oy;

	}

}
