import { isTouch } from './input.js';

/**
 * On-screen controls for phones / tablets: a virtual joystick (left) and
 * action buttons (right). Drag anywhere else on the screen to look around.
 */
export class TouchControls {

	constructor( input ) {

		this.input = input;
		this.root = document.getElementById( 'touch' );
		this.stick = document.getElementById( 'stick' );
		this.knob = document.getElementById( 'knob' );
		this.btnWrap = document.getElementById( 'tbtns' );
		this.buttons = [];
		this.stickId = null;
		if ( isTouch ) document.body.classList.add( 'touch' );

		const R = 48;
		const move = ( e ) => {

			const r = this.stick.getBoundingClientRect();
			let x = e.clientX - ( r.left + r.width / 2 ), y = e.clientY - ( r.top + r.height / 2 );
			const l = Math.hypot( x, y );
			if ( l > R ) {

				x *= R / l; y *= R / l;

			}

			this.knob.style.transform = `translate(${x}px, ${y}px)`;
			input.touchAxis.x = x / R;
			input.touchAxis.y = - y / R;

		};

		this.stick.addEventListener( 'pointerdown', ( e ) => {

			e.preventDefault();
			this.stickId = e.pointerId;
			this.stick.setPointerCapture( e.pointerId );
			this.stick.classList.add( 'on' );
			move( e );

		} );
		this.stick.addEventListener( 'pointermove', ( e ) => {

			if ( e.pointerId === this.stickId ) move( e );

		} );
		const end = ( e ) => {

			if ( e.pointerId !== this.stickId ) return;
			this.stickId = null;
			this.stick.classList.remove( 'on' );
			this.knob.style.transform = '';
			input.touchAxis.x = input.touchAxis.y = 0;

		};

		this.stick.addEventListener( 'pointerup', end );
		this.stick.addEventListener( 'pointercancel', end );

	}

	/** layout: [{ label, target: 'KeyQ' | 'mouse:left', big?, skill? }] */
	setLayout( stickLabel, layout ) {

		this.stick.dataset.label = stickLabel;
		this.btnWrap.innerHTML = '';
		this.buttons = layout.map( ( b ) => {

			const el = document.createElement( 'button' );
			el.className = 'tbtn' + ( b.big ? ' big' : '' );
			el.innerHTML = `<span>${b.label}</span><i></i>`;
			if ( b.pos ) Object.assign( el.style, b.pos );
			const down = ( e ) => {

				e.preventDefault();
				el.setPointerCapture( e.pointerId );
				el.classList.add( 'on' );
				this.input.virtual( b.target, true );

			};

			const up = ( e ) => {

				e.preventDefault();
				el.classList.remove( 'on' );
				this.input.virtual( b.target, false );

			};

			el.addEventListener( 'pointerdown', down );
			el.addEventListener( 'pointerup', up );
			el.addEventListener( 'pointercancel', up );
			el.addEventListener( 'contextmenu', ( e ) => e.preventDefault() );
			this.btnWrap.appendChild( el );
			return { el, skill: b.skill };

		} );

	}

	/** mirror skill cooldowns (0 = ready) onto the round buttons */
	updateCooldowns( fracs ) {

		for ( const b of this.buttons ) {

			if ( b.skill === undefined ) continue;
			const f = Math.max( 0, Math.min( 1, fracs[ b.skill ] || 0 ) );
			b.el.style.setProperty( '--cd', f );
			b.el.classList.toggle( 'cool', f > 0 );

		}

	}

	show( on ) {

		this.root.classList.toggle( 'hidden', ! ( on && isTouch ) );
		if ( ! on ) {

			this.input.vkeys.clear();
			this.input.touchAxis.x = this.input.touchAxis.y = 0;

		}

	}

}
