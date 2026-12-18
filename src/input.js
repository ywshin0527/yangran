/**
 * Unified input: keyboard + mouse, touch (virtual joystick / buttons / drag-to-look)
 * and physical gamepads (Gamepad API). Chapters read one shared state.
 */
export const isTouch = matchMedia( '(pointer: coarse)' ).matches || 'ontouchstart' in window;

// gamepad button index → virtual key / mouse button
const PAD_MAP = {
	0: 'Space', // A  : 용두포
	1: 'KeyF', // B  : 신기전
	2: 'ShiftLeft', // X : 돌격
	3: 'KeyF', // Y
	4: 'KeyQ', // LB : 좌현
	5: 'KeyE', // RB : 우현
	6: 'mouse:right', // LT : 조준 / 시점
	7: 'mouse:left', // RT : 발사 / 활
	9: 'KeyP', // Start
};

export class Input {

	constructor( canvas ) {

		this.canvas = canvas;
		this.keys = new Set();
		this.vkeys = new Set(); // touch buttons
		this.padKeys = new Set(); // gamepad buttons
		this.pressed = new Set();
		this.mouse = { x: 0, y: 0, dx: 0, dy: 0, left: false, right: false, leftPressed: false, leftReleased: false, rightPressed: false, wheel: 0 };
		this.touchAxis = { x: 0, y: 0 };
		this.padAxis = { x: 0, y: 0 };
		this.touchLook = false;
		this.padLook = false;
		this.padPrev = [];
		this.padConnected = false;
		this.locked = false;
		this.enabled = true;

		window.addEventListener( 'keydown', ( e ) => {

			if ( ! this.keys.has( e.code ) ) this.pressed.add( e.code );
			this.keys.add( e.code );
			if ( [ 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight' ].includes( e.code ) ) e.preventDefault();

		} );
		window.addEventListener( 'keyup', ( e ) => this.keys.delete( e.code ) );
		window.addEventListener( 'blur', () => {

			this.keys.clear();
			this.mouse.left = this.mouse.right = false;

		} );

		canvas.addEventListener( 'mousedown', ( e ) => {

			if ( e.button === 0 ) this.setMouse( 'left', true );
			if ( e.button === 2 ) this.setMouse( 'right', true );

		} );
		window.addEventListener( 'mouseup', ( e ) => {

			if ( e.button === 0 && this.mouse.left ) this.setMouse( 'left', false );
			if ( e.button === 2 ) this.setMouse( 'right', false );

		} );
		window.addEventListener( 'mousemove', ( e ) => {

			this.mouse.x = e.clientX / window.innerWidth * 2 - 1;
			this.mouse.y = - ( e.clientY / window.innerHeight ) * 2 + 1;
			this.mouse.dx += e.movementX || 0;
			this.mouse.dy += e.movementY || 0;

		} );
		canvas.addEventListener( 'wheel', ( e ) => {

			this.mouse.wheel += Math.sign( e.deltaY );
			e.preventDefault();

		}, { passive: false } );
		canvas.addEventListener( 'contextmenu', ( e ) => e.preventDefault() );
		document.addEventListener( 'pointerlockchange', () => {

			this.locked = document.pointerLockElement === canvas;

		} );

		// touch drag on the 3D view = look / orbit camera
		this.lookId = null;
		canvas.addEventListener( 'pointerdown', ( e ) => {

			if ( e.pointerType !== 'touch' ) return;
			e.preventDefault();
			if ( this.lookId !== null ) return;
			this.lookId = e.pointerId;
			this.lastX = e.clientX; this.lastY = e.clientY;
			this.touchLook = true;
			canvas.setPointerCapture( e.pointerId );

		} );
		canvas.addEventListener( 'pointermove', ( e ) => {

			if ( e.pointerId !== this.lookId ) return;
			this.mouse.dx += ( e.clientX - this.lastX ) * 1.7;
			this.mouse.dy += ( e.clientY - this.lastY ) * 1.7;
			this.lastX = e.clientX; this.lastY = e.clientY;

		} );
		const endLook = ( e ) => {

			if ( e.pointerId !== this.lookId ) return;
			this.lookId = null;
			this.touchLook = false;

		};

		canvas.addEventListener( 'pointerup', endLook );
		canvas.addEventListener( 'pointercancel', endLook );

		window.addEventListener( 'gamepadconnected', () => {

			this.padConnected = true;

		} );

	}

	setMouse( btn, on ) {

		const m = this.mouse;
		if ( btn === 'left' ) {

			if ( on && ! m.left ) m.leftPressed = true;
			if ( ! on && m.left ) m.leftReleased = true;
			m.left = on;

		} else {

			if ( on && ! m.right ) m.rightPressed = true;
			m.right = on;

		}

	}

	/** virtual press/release from on-screen buttons and gamepads */
	virtual( target, on, set = this.vkeys ) {

		if ( target.startsWith( 'mouse:' ) ) {

			this.setMouse( target.slice( 6 ), on );
			return;

		}

		if ( on ) {

			if ( ! set.has( target ) ) this.pressed.add( target );
			set.add( target );

		} else set.delete( target );

	}

	/** analog stick (x: right +, y: up/forward +) from touch joystick or gamepad */
	get axis() {

		const x = this.touchAxis.x + this.padAxis.x, y = this.touchAxis.y + this.padAxis.y;
		return { x: Math.max( - 1, Math.min( 1, x ) ), y: Math.max( - 1, Math.min( 1, y ) ) };

	}

	/** true while the camera is being dragged by touch or right stick */
	get looking() {

		return this.touchLook || this.padLook;

	}

	poll() {

		const pads = navigator.getGamepads ? navigator.getGamepads() : [];
		let gp = null;
		for ( const p of pads ) if ( p && p.connected ) {

			gp = p; break;

		}

		if ( ! gp ) {

			this.padAxis.x = this.padAxis.y = 0;
			this.padLook = false;
			return;

		}

		this.padConnected = true;
		const dz = ( v ) => ( Math.abs( v ) < 0.18 ? 0 : v );
		this.padAxis.x = dz( gp.axes[ 0 ] || 0 );
		this.padAxis.y = - dz( gp.axes[ 1 ] || 0 );
		const rx = dz( gp.axes[ 2 ] || 0 ), ry = dz( gp.axes[ 3 ] || 0 );
		this.padLook = rx !== 0 || ry !== 0;
		this.mouse.dx += rx * 16;
		this.mouse.dy += ry * 16;
		gp.buttons.forEach( ( b, i ) => {

			const on = b.pressed || b.value > 0.5;
			if ( on !== !! this.padPrev[ i ] && PAD_MAP[ i ] ) this.virtual( PAD_MAP[ i ], on, this.padKeys );
			this.padPrev[ i ] = on;

		} );
		// d-pad as menu navigation / confirm
		if ( gp.buttons[ 0 ] && gp.buttons[ 0 ].pressed && ! this.padA ) this.pressed.add( 'PadConfirm' );
		this.padA = gp.buttons[ 0 ] && gp.buttons[ 0 ].pressed;

	}

	requestLock() {

		if ( this.locked || isTouch ) return;
		try {

			const p = this.canvas.requestPointerLock();
			if ( p && p.catch ) p.catch( () => {} );

		} catch ( e ) { /* not supported */ }

	}

	exitLock() {

		if ( document.pointerLockElement ) document.exitPointerLock();

	}

	down( code ) {

		return this.enabled && ( this.keys.has( code ) || this.vkeys.has( code ) || this.padKeys.has( code ) );

	}

	hit( code ) {

		return this.enabled && this.pressed.has( code );

	}

	endFrame() {

		this.pressed.clear();
		this.mouse.dx = this.mouse.dy = 0;
		this.mouse.leftPressed = this.mouse.leftReleased = this.mouse.rightPressed = false;
		this.mouse.wheel = 0;

	}

}
