const $ = ( id ) => document.getElementById( id );

export class HUD {

	constructor() {

		this.root = $( 'hud' );
		this.mini = $( 'minimap' ).getContext( '2d' );
		this.bannerTimer = 0;
		this.flashTimer = 0;
		this.hitTimer = 0;
		this.skillEls = [];

	}

	show( on ) {

		this.root.classList.toggle( 'hidden', ! on );

	}

	setChapter( label, objective ) {

		$( 'chapterLabel' ).textContent = label;
		$( 'objective' ).textContent = objective;

	}

	setObjective( text ) {

		$( 'objective' ).textContent = text;

	}

	setHP( frac, label = '선체', text = '' ) {

		$( 'hpLabel' ).textContent = label;
		$( 'hpFill' ).style.width = `${Math.max( 0, frac ) * 100}%`;
		$( 'hpText' ).textContent = text;

	}

	setBoss( name, frac ) {

		const el = $( 'bossBar' );
		if ( name === null ) {

			el.classList.add( 'hidden' );
			return;

		}

		el.classList.remove( 'hidden' );
		$( 'bossName' ).textContent = name;
		$( 'bossFill' ).style.width = `${Math.max( 0, frac ) * 100}%`;

	}

	setSkills( list ) {

		const wrap = $( 'skills' );
		wrap.innerHTML = '';
		this.skillEls = list.map( ( s ) => {

			const d = document.createElement( 'div' );
			d.className = 'skill';
			d.innerHTML = `<div class="k">${s.key}</div><div class="n">${s.name}</div><div class="cd"></div>`;
			wrap.appendChild( d );
			return d;

		} );

	}

	updateSkills( fracs ) {

		fracs.forEach( ( f, i ) => {

			const el = this.skillEls[ i ];
			if ( ! el ) return;
			el.querySelector( '.cd' ).style.height = `${Math.max( 0, Math.min( 1, f ) ) * 100}%`;
			el.classList.toggle( 'ready', f <= 0 );

		} );

	}

	banner( title, sub = '', duration = 3 ) {

		$( 'bannerTitle' ).textContent = title;
		$( 'bannerSub' ).textContent = sub;
		$( 'banner' ).classList.add( 'on' );
		this.bannerTimer = duration;

	}

	flash() {

		$( 'damageFlash' ).classList.add( 'on' );
		this.flashTimer = 0.08;

	}

	hit( kill = false ) {

		const el = $( 'hitmarker' );
		el.classList.add( 'on' );
		el.classList.toggle( 'kill', kill );
		this.hitTimer = 0.08;

	}

	setCrosshair( on, power = 0 ) {

		$( 'crosshair' ).classList.toggle( 'hidden', ! on );
		$( 'power' ).style.setProperty( '--p', power );

	}

	setHint( text ) {

		$( 'hint' ).textContent = text;

	}

	setScore( text ) {

		$( 'score' ).textContent = text;

	}

	showMinimap( on ) {

		$( 'minimap' ).classList.toggle( 'hidden', ! on );

	}

	update( dt ) {

		if ( this.bannerTimer > 0 ) {

			this.bannerTimer -= dt;
			if ( this.bannerTimer <= 0 ) $( 'banner' ).classList.remove( 'on' );

		}

		if ( this.flashTimer > 0 ) {

			this.flashTimer -= dt;
			if ( this.flashTimer <= 0 ) $( 'damageFlash' ).classList.remove( 'on' );

		}

		if ( this.hitTimer > 0 ) {

			this.hitTimer -= dt;
			if ( this.hitTimer <= 0 ) $( 'hitmarker' ).classList.remove( 'on' );

		}

	}

	/** Radar: center + heading, list of {x,z,color,size} */
	drawMinimap( cx, cz, heading, range, blips, islands = [] ) {

		const g = this.mini, W = 200, R = 100;
		g.clearRect( 0, 0, W, W );
		g.save();
		g.beginPath(); g.arc( R, R, R - 2, 0, Math.PI * 2 ); g.clip();
		g.fillStyle = 'rgba(12, 40, 52, 0.6)'; g.fillRect( 0, 0, W, W );
		g.strokeStyle = 'rgba(212,166,58,0.25)';
		for ( const r of [ 0.33, 0.66 ] ) {

			g.beginPath(); g.arc( R, R, R * r, 0, Math.PI * 2 ); g.stroke();

		}

		const s = R / range;
		// rotate so the ship heading points up
		const ca = Math.cos( heading ), sa = Math.sin( heading );
		const tr = ( x, z ) => {

			const dx = x - cx, dz = z - cz;
			// world forward (sin h, cos h) -> screen up
			const rx = dx * ca - dz * sa;
			const ry = dx * sa + dz * ca;
			return [ R - rx * s, R - ry * s ];

		};

		g.fillStyle = 'rgba(70, 100, 60, 0.85)';
		for ( const is of islands ) {

			const [ x, y ] = tr( is.x, is.z );
			g.beginPath(); g.arc( x, y, is.r * s, 0, Math.PI * 2 ); g.fill();

		}

		for ( const b of blips ) {

			let [ x, y ] = tr( b.x, b.z );
			if ( b.edge ) {

				// clamp objectives to the rim so they always point the way
				const dx = x - R, dy = y - R, d = Math.hypot( dx, dy ), max = R - 10;
				if ( d > max ) {

					x = R + dx / d * max; y = R + dy / d * max;

				}

			}

			g.fillStyle = b.color;
			g.beginPath(); g.arc( x, y, b.size || 3.5, 0, Math.PI * 2 ); g.fill();
			if ( b.ring ) {

				g.strokeStyle = b.color; g.lineWidth = 1.5;
				g.beginPath(); g.arc( x, y, ( b.size || 3.5 ) + 3 + ( performance.now() / 120 ) % 5, 0, Math.PI * 2 ); g.stroke();

			}

		}

		g.restore();
		// player arrow
		g.fillStyle = '#f2d27a';
		g.beginPath(); g.moveTo( R, R - 9 ); g.lineTo( R + 6, R + 7 ); g.lineTo( R, R + 3 ); g.lineTo( R - 6, R + 7 ); g.closePath(); g.fill();

	}

}

export function showScreen( html, { center = false } = {} ) {

	const el = $( 'screen' );
	el.innerHTML = html;
	el.classList.remove( 'hidden' );
	el.classList.toggle( 'center', center );
	el.style.animation = 'none';
	void el.offsetWidth;
	el.style.animation = '';
	return el;

}

export function hideScreen() {

	$( 'screen' ).classList.add( 'hidden' );
	$( 'screen' ).innerHTML = '';

}
