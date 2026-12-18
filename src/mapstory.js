/**
 * Animated ink-on-hanji map that tells why the Imjin War (1592) happened.
 * Rendered on a 2D canvas inside the #cine overlay; returns Cutscene shots
 * whose cam() callbacks draw the map (the 3D camera is left untouched).
 */

const $ = ( id ) => document.getElementById( id );
const clamp01 = ( x ) => Math.max( 0, Math.min( 1, x ) );
const sm = ( x ) => {

	x = clamp01( x ); return x * x * ( 3 - 2 * x );

};

/* ---- rough coastlines, [lon, lat] ---- */
const KOREA = [ [ 124.4, 40.0 ], [ 125.2, 40.5 ], [ 126.0, 41.0 ], [ 126.9, 41.7 ], [ 127.5, 41.5 ], [ 128.3, 41.9 ], [ 129.0, 42.2 ], [ 129.6, 42.45 ], [ 130.0, 42.9 ], [ 130.7, 42.3 ],
	[ 130.0, 41.9 ], [ 129.8, 41.3 ], [ 129.4, 40.9 ], [ 128.6, 40.3 ], [ 128.0, 40.0 ], [ 127.5, 39.8 ], [ 127.4, 39.3 ], [ 127.6, 39.0 ], [ 128.3, 38.6 ], [ 128.6, 38.1 ], [ 128.95, 37.7 ],
	[ 129.4, 37.0 ], [ 129.45, 36.4 ], [ 129.55, 36.0 ], [ 129.35, 35.45 ], [ 129.2, 35.2 ], [ 129.05, 35.08 ], [ 128.75, 35.05 ], [ 128.5, 35.02 ], [ 128.46, 34.93 ], [ 128.44, 34.84 ], [ 128.4, 34.8 ], [ 128.3, 34.84 ], [ 128.0, 34.88 ],
	[ 127.7, 34.7 ], [ 127.4, 34.6 ], [ 127.0, 34.5 ], [ 126.6, 34.3 ], [ 126.3, 34.45 ], [ 126.3, 34.9 ], [ 126.45, 35.3 ], [ 126.5, 35.7 ], [ 126.7, 36.0 ], [ 126.5, 36.3 ],
	[ 126.15, 36.75 ], [ 126.6, 37.0 ], [ 126.65, 37.45 ], [ 126.35, 37.75 ], [ 125.8, 37.85 ], [ 125.25, 37.8 ], [ 125.1, 38.2 ], [ 124.85, 38.55 ], [ 125.35, 38.75 ], [ 125.2, 39.3 ],
	[ 124.75, 39.6 ] ];
const MAINLAND = [ [ 110, 30 ], [ 121.8, 30.9 ], [ 121.0, 32.0 ], [ 120.4, 33.3 ], [ 119.3, 34.6 ], [ 120.3, 35.9 ], [ 121.5, 36.75 ], [ 122.6, 37.4 ], [ 121.5, 37.8 ], [ 120.7, 37.75 ],
	[ 119.1, 37.2 ], [ 118.9, 38.0 ], [ 117.7, 38.7 ], [ 118.8, 39.2 ], [ 119.6, 39.9 ], [ 121.0, 40.85 ], [ 122.2, 40.5 ], [ 121.4, 39.6 ], [ 121.2, 38.85 ], [ 122.2, 39.3 ], [ 123.3, 39.75 ],
	[ 124.4, 40.0 ], [ 125.2, 40.5 ], [ 126.0, 41.0 ], [ 126.9, 41.7 ], [ 127.5, 41.5 ], [ 128.3, 41.9 ], [ 129.0, 42.2 ], [ 129.6, 42.45 ], [ 130.0, 42.9 ], [ 130.7, 42.3 ],
	[ 131.4, 42.7 ], [ 132.4, 43.1 ], [ 133.8, 42.8 ], [ 135.5, 43.8 ], [ 138, 46 ], [ 110, 46 ] ];
const KYUSHU = [ [ 129.75, 33.35 ], [ 130.4, 33.65 ], [ 130.95, 33.95 ], [ 131.5, 33.6 ], [ 131.75, 33.25 ], [ 131.9, 32.7 ], [ 131.5, 32.0 ], [ 131.3, 31.4 ], [ 130.7, 31.0 ],
	[ 130.2, 31.25 ], [ 130.2, 31.9 ], [ 130.5, 32.5 ], [ 130.15, 32.75 ], [ 129.75, 32.6 ], [ 129.6, 33.1 ] ];
const SHIKOKU = [ [ 132.0, 33.35 ], [ 132.6, 33.75 ], [ 133.1, 34.15 ], [ 133.8, 34.35 ], [ 134.6, 34.2 ], [ 134.7, 33.8 ], [ 134.2, 33.25 ], [ 133.6, 33.5 ], [ 133.0, 32.75 ], [ 132.5, 33.0 ] ];
const HONSHU = [ [ 130.9, 33.95 ], [ 130.9, 34.4 ], [ 131.5, 34.65 ], [ 132.3, 35.1 ], [ 133.1, 35.6 ], [ 134.2, 35.55 ], [ 135.3, 35.6 ], [ 136.05, 35.7 ], [ 136.2, 36.2 ],
	[ 136.75, 36.95 ], [ 137.3, 37.5 ], [ 137.1, 36.8 ], [ 138.2, 37.15 ], [ 139.0, 37.95 ], [ 139.8, 39.0 ], [ 140.0, 40.0 ], [ 139.9, 40.6 ], [ 140.3, 41.2 ], [ 141.2, 41.1 ],
	[ 141.4, 41.4 ], [ 141.5, 40.5 ], [ 142.0, 39.6 ], [ 141.5, 38.8 ], [ 141.0, 38.3 ], [ 140.95, 37.2 ], [ 140.6, 36.3 ], [ 140.85, 35.7 ], [ 140.35, 35.1 ], [ 139.85, 35.3 ],
	[ 139.15, 35.15 ], [ 138.85, 34.6 ], [ 138.2, 34.6 ], [ 137.0, 34.7 ], [ 136.85, 34.35 ], [ 136.2, 33.9 ], [ 135.75, 33.45 ], [ 135.1, 33.9 ], [ 135.2, 34.3 ],
	[ 135.4, 34.65 ], [ 134.7, 34.75 ], [ 133.9, 34.5 ], [ 133.1, 34.35 ], [ 132.4, 34.3 ], [ 131.8, 34.0 ], [ 131.2, 33.95 ] ];
const HOKKAIDO = [ [ 140.1, 41.42 ], [ 140.7, 41.77 ], [ 141.1, 41.75 ], [ 140.6, 42.3 ], [ 141.6, 42.6 ], [ 143.25, 41.92 ], [ 144.4, 42.95 ], [ 145.6, 43.3 ], [ 145, 45 ], [ 141.7, 45.4 ], [ 141.3, 43.2 ], [ 140.4, 43.3 ], [ 139.9, 42.6 ] ];
const ellipse = ( lon, lat, rx, ry, n = 14 ) => Array.from( { length: n }, ( _, i ) => [ lon + Math.cos( i / n * Math.PI * 2 ) * rx, lat + Math.sin( i / n * Math.PI * 2 ) * ry ] );
const ISLES = [ ellipse( 126.55, 33.38, 0.4, 0.17 ), ellipse( 129.3, 34.42, 0.12, 0.36, 10 ), [ [ 128.48, 34.99 ], [ 128.6, 35.02 ], [ 128.72, 34.96 ], [ 128.74, 34.84 ], [ 128.66, 34.72 ], [ 128.56, 34.71 ], [ 128.5, 34.8 ], [ 128.475, 34.9 ] ], ellipse( 128.49, 34.765, 0.035, 0.022, 10 ), ellipse( 126.4, 37.7, 0.12, 0.1, 8 ) ];

const PLACES = {
	hanyang: [ 126.98, 37.57, '한양' ], busan: [ 129.04, 35.1, '부산진' ], dongnae: [ 129.08, 35.21, '동래성' ], chungju: [ 127.93, 36.99, '충주 탄금대' ],
	pyeongyang: [ 125.75, 39.02, '평양' ], uiju: [ 124.53, 40.2, '의주' ], nagoya: [ 129.95, 33.53, '나고야성' ], osaka: [ 135.5, 34.69, '오사카' ],
	beijing: [ 116.4, 39.9, '북경' ], okpo: [ 128.7, 34.95, '옥포' ], sacheon: [ 128.07, 35.0, '사천' ], dangpo: [ 128.38, 34.8, '당포' ],
	gyeonnae: [ 128.47, 34.95, '견내량' ], hansan: [ 128.49, 34.765, '한산도' ], yeosu: [ 127.73, 34.74, '전라좌수영' ], jinju: [ 128.08, 35.19, '진주' ],
};

/* arrow routes */
const R = {
	invade: [ [ 129.95, 33.6 ], [ 129.6, 34.1 ], [ 129.25, 34.75 ], [ 129.06, 35.06 ] ],
	ming: [ [ 129.1, 35.3 ], [ 128.2, 36.6 ], [ 126.9, 37.7 ], [ 125.6, 39.3 ], [ 124.3, 40.4 ], [ 121.5, 40.6 ], [ 117.2, 40.0 ] ],
	route1: [ [ 129.05, 35.2 ], [ 128.6, 35.9 ], [ 128.2, 36.5 ], [ 127.93, 36.99 ], [ 127.4, 37.3 ], [ 127.0, 37.55 ] ],
	route2: [ [ 129.3, 35.45 ], [ 129.2, 35.9 ], [ 128.8, 36.6 ], [ 128.3, 37.1 ], [ 127.5, 37.4 ], [ 127.05, 37.6 ] ],
	route3: [ [ 128.9, 35.15 ], [ 128.3, 35.5 ], [ 127.9, 36.2 ], [ 127.4, 36.8 ], [ 126.95, 37.5 ] ],
	north: [ [ 126.95, 37.6 ], [ 126.6, 38.3 ], [ 126.0, 38.75 ], [ 125.8, 39.0 ] ],
	flight: [ [ 126.98, 37.62 ], [ 126.4, 38.3 ], [ 125.8, 39.1 ], [ 125.0, 39.7 ], [ 124.55, 40.15 ] ],
	navy: [ [ 127.73, 34.7 ], [ 128.1, 34.68 ], [ 128.45, 34.78 ], [ 128.68, 34.93 ] ],
	navy2: [ [ 128.68, 34.93 ], [ 128.3, 34.9 ], [ 128.07, 34.98 ] ],
	supply: [ [ 129.06, 35.05 ], [ 128.6, 34.75 ], [ 128.0, 34.55 ], [ 127.0, 34.35 ], [ 126.2, 34.6 ], [ 126.25, 35.6 ], [ 126.3, 36.9 ], [ 125.6, 37.85 ], [ 125.0, 38.6 ], [ 125.5, 38.9 ] ],
};

const INK = '#2a1d12', RED = '#b3261e', BLUE = '#1f4e8c', GOLD = '#c8962a';

export class MapStory {

	constructor() {

		this.cv = $( 'mapStory' );
		this.g = this.cv.getContext( '2d' );
		this.view = { lon: 129, lat: 36.4, z: 1 };
		this.paper = null;

	}

	show( on ) {

		this.cv.classList.toggle( 'on', on );
		if ( on ) this.resize();

	}

	resize() {

		const dpr = Math.min( 2, devicePixelRatio || 1 );
		const w = Math.round( innerWidth * dpr ), h = Math.round( innerHeight * dpr );
		if ( this.cv.width !== w || this.cv.height !== h ) {

			this.cv.width = w; this.cv.height = h; this.paper = null;

		}

		this.dpr = dpr;

	}

	makePaper( w, h ) {

		const c = document.createElement( 'canvas' );
		c.width = w; c.height = h;
		const g = c.getContext( '2d' );
		const grd = g.createRadialGradient( w / 2, h / 2, Math.min( w, h ) * 0.2, w / 2, h / 2, Math.max( w, h ) * 0.75 );
		grd.addColorStop( 0, '#e9dcbc' ); grd.addColorStop( 1, '#a88d62' );
		g.fillStyle = grd; g.fillRect( 0, 0, w, h );
		// fibres & blotches
		let s = 7;
		const rnd = () => ( s = ( s * 16807 ) % 2147483647 ) / 2147483647;
		for ( let i = 0; i < 2600; i ++ ) {

			g.strokeStyle = `rgba(90,60,30,${0.03 + rnd() * 0.05})`;
			g.lineWidth = 0.5 + rnd();
			const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = 4 + rnd() * 18;
			g.beginPath(); g.moveTo( x, y ); g.lineTo( x + Math.cos( a ) * l, y + Math.sin( a ) * l ); g.stroke();

		}

		for ( let i = 0; i < 40; i ++ ) {

			const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 160;
			const b = g.createRadialGradient( x, y, 0, x, y, r );
			b.addColorStop( 0, 'rgba(120,85,40,0.07)' ); b.addColorStop( 1, 'rgba(120,85,40,0)' );
			g.fillStyle = b; g.fillRect( x - r, y - r, r * 2, r * 2 );

		}

		return c;

	}

	/** lon/lat → canvas px for the current view */
	P( lon, lat ) {

		const W = this.cv.width, H = this.cv.height;
		const k = Math.min( W / 15, H / 9.5 ) * this.view.z; // px per degree latitude
		const kx = k * 0.81;
		return [ W / 2 + ( lon - this.view.lon ) * kx, H / 2 - ( lat - this.view.lat ) * k ];

	}

	poly( pts, close = true ) {

		const g = this.g;
		g.beginPath();
		pts.forEach( ( [ lon, lat ], i ) => {

			const [ x, y ] = this.P( lon, lat );
			i ? g.lineTo( x, y ) : g.moveTo( x, y );

		} );
		if ( close ) g.closePath();

	}

	land( pts, fill, hi = 0 ) {

		const g = this.g, d = this.dpr;
		this.poly( pts );
		g.save();
		g.shadowColor = 'rgba(40,25,10,0.35)'; g.shadowBlur = 14 * d;
		g.fillStyle = fill; g.fill();
		g.restore();
		g.lineJoin = 'round';
		g.strokeStyle = 'rgba(42,29,18,0.85)'; g.lineWidth = 1.6 * d; g.stroke();
		// water-line hatching (ink wash ring)
		g.strokeStyle = 'rgba(42,29,18,0.18)'; g.lineWidth = 6 * d; g.stroke();
		if ( hi > 0 ) {

			g.fillStyle = `rgba(200,150,42,${0.22 * hi})`; g.fill();

		}

	}

	/** partial polyline route as a tapered brush arrow, progress u∈[0,1] */
	arrow( route, u, color, width = 7 ) {

		if ( u <= 0 ) return;
		const g = this.g, d = this.dpr;
		const pts = route.map( ( [ a, b ] ) => this.P( a, b ) );
		// resample to a smooth catmull-rom path
		const sm2 = [];
		for ( let i = 0; i < pts.length - 1; i ++ ) {

			const p0 = pts[ Math.max( 0, i - 1 ) ], p1 = pts[ i ], p2 = pts[ i + 1 ], p3 = pts[ Math.min( pts.length - 1, i + 2 ) ];
			for ( let t = 0; t < 1; t += 0.08 ) {

				const t2 = t * t, t3 = t2 * t;
				sm2.push( [ 0.5 * ( 2 * p1[ 0 ] + ( - p0[ 0 ] + p2[ 0 ] ) * t + ( 2 * p0[ 0 ] - 5 * p1[ 0 ] + 4 * p2[ 0 ] - p3[ 0 ] ) * t2 + ( - p0[ 0 ] + 3 * p1[ 0 ] - 3 * p2[ 0 ] + p3[ 0 ] ) * t3 ),
					0.5 * ( 2 * p1[ 1 ] + ( - p0[ 1 ] + p2[ 1 ] ) * t + ( 2 * p0[ 1 ] - 5 * p1[ 1 ] + 4 * p2[ 1 ] - p3[ 1 ] ) * t2 + ( - p0[ 1 ] + 3 * p1[ 1 ] - 3 * p2[ 1 ] + p3[ 1 ] ) * t3 ) ] );

			}

		}

		sm2.push( pts[ pts.length - 1 ] );
		let total = 0;
		const L = [ 0 ];
		for ( let i = 1; i < sm2.length; i ++ ) L.push( total += Math.hypot( sm2[ i ][ 0 ] - sm2[ i - 1 ][ 0 ], sm2[ i ][ 1 ] - sm2[ i - 1 ][ 1 ] ) );
		const end = total * clamp01( u );
		const vis = [ sm2[ 0 ] ];
		let head = sm2[ 0 ], dir = [ 1, 0 ];
		for ( let i = 1; i < sm2.length; i ++ ) {

			if ( L[ i ] <= end ) {

				vis.push( sm2[ i ] ); head = sm2[ i ];

			} else {

				const f = ( end - L[ i - 1 ] ) / ( L[ i ] - L[ i - 1 ] || 1 );
				head = [ sm2[ i - 1 ][ 0 ] + ( sm2[ i ][ 0 ] - sm2[ i - 1 ][ 0 ] ) * f, sm2[ i - 1 ][ 1 ] + ( sm2[ i ][ 1 ] - sm2[ i - 1 ][ 1 ] ) * f ];
				vis.push( head );
				break;

			}

		}

		for ( let i = vis.length - 1; i > 0; i -- ) {

			const dx = vis[ i ][ 0 ] - vis[ i - 1 ][ 0 ], dy = vis[ i ][ 1 ] - vis[ i - 1 ][ 1 ];
			const l = Math.hypot( dx, dy );
			if ( l > 0.5 ) {

				dir = [ dx / l, dy / l ]; break;

			}

		}

		const w = width * d;
		g.save();
		g.lineCap = 'round'; g.lineJoin = 'round';
		// soft shadow + body, tapered by drawing segments with growing width
		for ( const pass of [ 0, 1 ] ) {

			g.strokeStyle = pass ? color : 'rgba(30,15,5,0.25)';
			for ( let i = 1; i < vis.length; i ++ ) {

				const f = 0.35 + 0.65 * ( i / vis.length );
				g.lineWidth = w * f * ( pass ? 1 : 1.5 );
				g.beginPath(); g.moveTo( vis[ i - 1 ][ 0 ], vis[ i - 1 ][ 1 ] ); g.lineTo( vis[ i ][ 0 ], vis[ i ][ 1 ] ); g.stroke();

			}

		}

		// head
		const [ hx, hy ] = head, [ ux, uy ] = dir, s = w * 1.9;
		g.fillStyle = color;
		g.beginPath();
		g.moveTo( hx + ux * s * 1.1, hy + uy * s * 1.1 );
		g.lineTo( hx - uy * s - ux * s * 0.3, hy + ux * s - uy * s * 0.3 );
		g.lineTo( hx + uy * s - ux * s * 0.3, hy - ux * s - uy * s * 0.3 );
		g.closePath(); g.fill();
		g.restore();

	}

	label( text, lon, lat, { size = 18, color = INK, alpha = 1, dx = 10, dy = - 8, align = 'left', font = 'Noto Serif KR', weight = 700 } = {} ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr;
		const [ x, y ] = this.P( lon, lat );
		g.save();
		g.globalAlpha = clamp01( alpha );
		g.font = `${weight} ${size * d}px "${font}", serif`;
		g.textAlign = align; g.textBaseline = 'middle';
		g.lineWidth = 4 * d; g.strokeStyle = 'rgba(235,222,190,0.85)';
		g.strokeText( text, x + dx * d, y + dy * d );
		g.fillStyle = color; g.fillText( text, x + dx * d, y + dy * d );
		g.restore();

	}

	dot( lon, lat, color = INK, alpha = 1, r = 4.5 ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr;
		const [ x, y ] = this.P( lon, lat );
		g.save(); g.globalAlpha = clamp01( alpha );
		g.fillStyle = color; g.strokeStyle = 'rgba(235,222,190,0.9)'; g.lineWidth = 2 * d;
		g.beginPath(); g.arc( x, y, r * d, 0, Math.PI * 2 ); g.fill(); g.stroke();
		g.restore();

	}

	place( key, alpha = 1, opts = {} ) {

		const [ lon, lat, name ] = PLACES[ key ];
		this.dot( lon, lat, opts.color || INK, alpha, opts.r );
		this.label( opts.text || name, lon, lat, { ...opts, alpha } );

	}

	/** pulsing burn / battle marker */
	burst( lon, lat, t, color = RED, alpha = 1, scale = 1 ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr;
		const [ x, y ] = this.P( lon, lat );
		g.save(); g.globalAlpha = clamp01( alpha );
		for ( let k = 0; k < 2; k ++ ) {

			const f = ( t * 0.9 + k * 0.5 ) % 1;
			g.strokeStyle = color; g.globalAlpha = clamp01( alpha ) * ( 1 - f );
			g.lineWidth = 2.5 * d;
			g.beginPath(); g.arc( x, y, ( 6 + f * 26 ) * d * scale, 0, Math.PI * 2 ); g.stroke();

		}

		g.globalAlpha = clamp01( alpha );
		g.fillStyle = color;
		g.beginPath(); g.arc( x, y, 6 * d * scale, 0, Math.PI * 2 ); g.fill();
		g.restore();

	}

	/** small ship glyphs for fleets */
	fleet( lon, lat, n, color, alpha = 1, heading = 0, spread = 0.12 ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr;
		g.save(); g.globalAlpha = clamp01( alpha ); g.fillStyle = color;
		for ( let i = 0; i < n; i ++ ) {

			const a = i * 2.39996, r = Math.sqrt( i ) * spread;
			const [ x, y ] = this.P( lon + Math.cos( a ) * r * 1.2, lat + Math.sin( a ) * r );
			g.save(); g.translate( x, y ); g.rotate( heading );
			g.beginPath(); g.ellipse( 0, 0, 7 * d, 2.6 * d, 0, 0, Math.PI * 2 ); g.fill();
			g.fillRect( - 0.8 * d, - 7 * d, 1.6 * d, 6 * d );
			g.restore();

		}

		g.restore();

	}

	/** big calligraphic caption on the map (top-left) */
	caption( main, sub, alpha ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr, W = this.cv.width, H = this.cv.height;
		g.save(); g.globalAlpha = clamp01( alpha );
		const x = W * 0.06, y = H * 0.11 + 70 * d;
		g.textAlign = 'left'; g.textBaseline = 'alphabetic';
		g.font = `${Math.round( Math.min( W, H * 1.6 ) * 0.052 )}px "Nanum Brush Script", cursive`;
		g.fillStyle = INK; g.fillText( main, x, y );
		if ( sub ) {

			g.font = `700 ${15 * d}px "Noto Serif KR", serif`;
			g.fillStyle = RED; g.fillText( sub, x + 4 * d, y + 30 * d );

		}

		g.restore();

	}

	seal( text, lon, lat, alpha, size = 46 ) {

		if ( alpha <= 0 ) return;
		const g = this.g, d = this.dpr;
		const [ x, y ] = this.P( lon, lat );
		const s = size * d;
		g.save(); g.globalAlpha = clamp01( alpha ) * 0.9;
		g.translate( x, y ); g.rotate( - 0.06 );
		g.fillStyle = RED; g.fillRect( - s / 2, - s / 2, s, s );
		g.fillStyle = '#f3e6c8';
		g.font = `900 ${s * 0.36}px "Noto Serif KR", serif`;
		g.textAlign = 'center'; g.textBaseline = 'middle';
		const half = Math.ceil( text.length / 2 );
		if ( text.length > 2 ) {

			g.fillText( text.slice( 0, half ), 0, - s * 0.2 ); g.fillText( text.slice( half ), 0, s * 0.22 );

		} else g.fillText( text, 0, 0 );

		g.restore();

	}

	base( hiKorea = 0, hiJapan = 0 ) {

		const g = this.g, W = this.cv.width, H = this.cv.height;
		if ( ! this.paper ) this.paper = this.makePaper( W, H );
		g.drawImage( this.paper, 0, 0 );
		// sea wash
		g.fillStyle = 'rgba(60,90,95,0.10)'; g.fillRect( 0, 0, W, H );
		this.land( MAINLAND, '#d9c79f' );
		this.land( HOKKAIDO, '#dccaa2' );
		this.land( HONSHU, '#dccaa2', hiJapan );
		this.land( SHIKOKU, '#dccaa2', hiJapan );
		this.land( KYUSHU, '#dccaa2', hiJapan );
		this.land( KOREA, '#e6d7b2', hiKorea );
		for ( const is of ISLES ) this.land( is, '#e6d7b2' );
		// realm names
		const big = { size: 30, weight: 900, align: 'center', dx: 0, dy: 0, color: 'rgba(42,29,18,0.55)' };
		this.label( '明', 117.6, 37.6, big );
		this.label( '朝鮮', 127.6, 39.9, big );
		this.label( '日本', 136.6, 36.2, big );

	}

	/** camera tween */
	setView( a, b, u ) {

		const e = sm( u );
		this.view.lon = a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * e;
		this.view.lat = a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * e;
		this.view.z = a[ 2 ] * Math.pow( b[ 2 ] / a[ 2 ], e );

	}

	/** Cutscene shots: the road to war */
	shots() {

		const self = this;
		const F = ( u, a, b ) => clamp01( ( u - a ) / ( b - a ) ); // fade/progress helper
		const V0 = [ 129.5, 36.6, 0.85 ], V1 = [ 133.5, 35.0, 1.05 ], V2 = [ 123.2, 37.3, 0.6 ], V3b = [ 130.8, 35.7, 0.95 ], V6 = [ 127.2, 35.7, 1.45 ], V3 = [ 128.0, 36.8, 1.25 ], V4 = [ 127.4, 37.3, 1.35 ], V5 = [ 128.3, 35.2, 2.6 ];
		const shot = ( dur, text, view, draw, extra = {} ) => ( {
			dur, text, noFade: true, ...extra,
			cam: ( _e, _c, u ) => {

				self.resize();
				self.setView( view[ 0 ], view[ 1 ], u );
				draw( u, u * dur );

			},
		} );
		const jp = ( a ) => ( { color: RED, alpha: a } );

		return [
			shot( 8, '1590년, 백 년 넘게 이어진 일본의 전국시대가 끝났다. 도요토미 히데요시가 마침내 일본을 하나로 통일한 것이다.', [ V0, V1 ], ( u, t ) => {

				this.base( 0, F( u, 0.25, 0.6 ) );
				this.place( 'osaka', F( u, 0.3, 0.45 ), jp( 1 ) );
				this.seal( '天下統一', 137.8, 33.2, F( u, 0.5, 0.65 ), 58 );
				this.caption( '전쟁의 씨앗', '1590 · 일본 통일', F( u, 0.05, 0.2 ) );
				for ( const [ lon, lat ] of [ [ 131.0, 32.5 ], [ 133.4, 34.6 ], [ 136.2, 35.6 ], [ 139.6, 35.8 ], [ 140.6, 38.6 ] ] ) this.burst( lon, lat, t + lon, RED, 1 - F( u, 0.4, 0.7 ), 0.7 );

			}, { onStart: () => this.show( true ) } ),
			shot( 9, '전쟁으로 커진 영주들의 힘을 밖으로 돌리고, 대륙까지 차지하려는 욕심에서 히데요시는 명나라 정복을 꿈꾸었다.', [ V1, V2 ], ( u, t ) => {

				this.base( 0, 0.6 );
				this.place( 'osaka', 1, jp( 1 ) );
				this.place( 'beijing', F( u, 0.4, 0.55 ), { color: GOLD, dx: 12 } );
				this.seal( '征明', 120.0, 38.2, F( u, 0.7, 0.85 ), 52 );
				this.arrow( [ [ 135.5, 34.7 ], [ 131.5, 34.2 ], [ 129.95, 33.6 ], ...R.ming.slice( 0 ) ], F( u, 0.15, 0.75 ), 'rgba(179,38,30,0.75)', 9 );
				this.caption( '대륙 정복의 야망', '정명(征明) — 명을 치러 가겠다', F( u, 0.05, 0.2 ) );

			} ),
			shot( 9.5, '히데요시는 조선에 "명나라로 가는 길을 빌려 달라(정명가도)"고 요구하였다. 조선은 오랜 우방인 명을 배신할 수 없다며 이를 거절하였다.', [ V2, V3 ], ( u, t ) => {

				this.base( F( u, 0.4, 0.6 ) * ( 0.7 + 0.3 * Math.sin( t * 4 ) ), 0.4 );
				this.place( 'beijing', 1, { color: GOLD, dx: 12 } );
				this.place( 'hanyang', F( u, 0.1, 0.25 ), { color: BLUE } );
				this.arrow( R.ming, 1, 'rgba(179,38,30,0.35)', 7 );
				this.seal( '假道', 128.6, 38.4, F( u, 0.15, 0.3 ), 50 );
				// refusal stamp ✕ over the route
				const k = F( u, 0.55, 0.7 );
				if ( k > 0 ) {

					const g = this.g, d = this.dpr, [ x, y ] = this.P( 126.6, 38.4 );
					g.save(); g.globalAlpha = k; g.strokeStyle = BLUE; g.lineWidth = 9 * d; g.lineCap = 'round';
					const s = 34 * d * ( 1.6 - 0.6 * k );
					g.beginPath(); g.moveTo( x - s, y - s ); g.lineTo( x + s, y + s ); g.moveTo( x + s, y - s ); g.lineTo( x - s, y + s ); g.stroke();
					g.restore();
					this.label( '거절!', 126.6, 38.4, { color: BLUE, size: 26, alpha: k, dx: 46, dy: 0, weight: 900 } );

				}

				this.caption( '정명가도(征明假道)', '"명을 칠 테니 길을 빌려 달라"', F( u, 0.05, 0.2 ) );

			} ),
			shot( 10, '앞서 일본에 다녀온 통신사 황윤길은 "반드시 쳐들어온다"고 했지만, 김성일은 "그럴 기색이 없다"고 아뢰었다. 조정은 의견이 갈렸고, 오랜 평화 속에 방비는 허술하였다.', [ V3, V3b ], ( u, t ) => {

				this.base( 0.3, 0.3 );
				this.place( 'hanyang', 1, { color: BLUE } );
				this.place( 'nagoya', F( u, 0.55, 0.7 ), { ...jp( 1 ), text: '나고야성 (침략 기지)' } );
				this.arrow( [ [ 126.98, 37.5 ], [ 128.5, 36.0 ], [ 130.2, 34.6 ], [ 133.5, 34.4 ], [ 135.4, 34.6 ] ], F( u, 0.05, 0.35 ), 'rgba(42,29,18,0.45)', 4 );
				this.label( '황윤길 — "반드시 침략한다"', 130.6, 36.2, { color: RED, size: 17, alpha: F( u, 0.2, 0.32 ) } );
				this.label( '김성일 — "그럴 기색이 없다"', 130.6, 35.55, { color: BLUE, size: 17, alpha: F( u, 0.35, 0.47 ) } );
				this.fleet( 129.9, 33.25, Math.floor( F( u, 0.6, 0.95 ) * 40 ), RED, 1, 0, 0.09 );
				this.caption( '엇갈린 보고', '1590–1591 · 조선 통신사', F( u, 0.05, 0.2 ) );

			} ),
			shot( 9, '1592년 음력 4월 13일, 고니시 유키나가의 선봉대가 부산포에 상륙하였다. 부산진의 정발, 동래성의 송상현이 끝까지 맞서다 순절하였다.', [ V3b, V5 ], ( u, t ) => {

				this.base( 0, 0 );
				this.place( 'nagoya', 1, jp( 1 ) );
				this.arrow( R.invade, F( u, 0.05, 0.4 ), RED, 10 );
				this.fleet( 129.95 + ( 129.1 - 129.95 ) * F( u, 0.05, 0.4 ), 33.5 + ( 34.95 - 33.5 ) * F( u, 0.05, 0.4 ), 26, RED, 1 - F( u, 0.45, 0.55 ), - 1.1, 0.06 );
				this.burst( 129.04, 35.1, t, RED, F( u, 0.4, 0.45 ), 1.1 );
				this.burst( 129.08, 35.21, t + 0.3, RED, F( u, 0.55, 0.6 ), 1.1 );
				this.place( 'busan', F( u, 0.4, 0.5 ), { text: '부산진 — 정발 순절', dx: 14 } );
				this.place( 'dongnae', F( u, 0.55, 0.65 ), { text: '동래성 — 송상현 순절', dx: 14, dy: - 22 } );
				this.caption( '1592. 4. 13', '임진왜란의 시작', F( u, 0.05, 0.2 ) );

			} ),
			shot( 11, '왜군은 세 갈래로 북상하였다. 충주 탄금대에서 신립의 군대가 무너지자 임금 선조는 의주로 피란하였고, 5월 3일 한양이 함락되었다.', [ V5, V4 ], ( u, t ) => {

				this.base( 0, 0 );
				this.burst( 129.04, 35.1, t, RED, 0.6, 0.8 );
				for ( const [ r, a, b ] of [ [ R.route1, 0.02, 0.45 ], [ R.route2, 0.08, 0.5 ], [ R.route3, 0.12, 0.52 ] ] ) this.arrow( r, F( u, a, b ), RED, 8 );
				this.burst( 127.93, 36.99, t, RED, F( u, 0.25, 0.3 ) );
				this.place( 'chungju', F( u, 0.25, 0.35 ), { text: '탄금대 — 신립 패배', dx: 14 } );
				this.arrow( R.flight, F( u, 0.5, 0.8 ), BLUE, 5 );
				this.place( 'uiju', F( u, 0.7, 0.8 ), { color: BLUE, text: '의주 (선조 피란)' } );
				this.burst( 126.98, 37.57, t, RED, F( u, 0.55, 0.6 ), 1.3 );
				this.place( 'hanyang', 1, { color: BLUE, text: F( u, 0, 0.58 ) < 1 ? '한양' : '한양 함락 (5.3)', dx: - 14, align: 'right' } );
				this.arrow( R.north, F( u, 0.78, 0.98 ), RED, 7 );
				this.place( 'pyeongyang', F( u, 0.85, 0.95 ), { text: '평양' } );
				this.caption( '20일 만의 함락', '세 갈래 북상', F( u, 0.05, 0.2 ) );

			} ),
			shot( 11, '그러나 바다는 달랐다. 전라좌수사 이순신은 옥포·사천·당포에서 연이어 왜 수군을 격파하였다. 서해로 돌아 평양까지 군량을 나르려던 왜군의 계획이 흔들렸다.', [ V4, V6 ], ( u, t ) => {

				this.base( 0, 0 );
				this.place( 'yeosu', F( u, 0.05, 0.15 ), { color: BLUE, text: '전라좌수영 (여수)', dx: - 12, dy: 16, align: 'right' } );
				this.arrow( R.supply, F( u, 0.05, 0.4 ), 'rgba(179,38,30,0.55)', 5 );
				this.label( '왜군 보급로 (계획)', 126.2, 35.2, { color: RED, size: 15, alpha: F( u, 0.3, 0.4 ), dx: - 12, align: 'right' } );
				this.arrow( R.navy, F( u, 0.35, 0.55 ), BLUE, 7 );
				this.arrow( R.navy2, F( u, 0.6, 0.75 ), BLUE, 7 );
				this.burst( 128.7, 34.95, t, BLUE, F( u, 0.5, 0.55 ) );
				this.place( 'okpo', F( u, 0.5, 0.58 ), { color: BLUE, text: '옥포 ⚔', dx: 12 } );
				this.burst( 128.07, 35.0, t + 0.3, BLUE, F( u, 0.72, 0.77 ) );
				this.place( 'sacheon', F( u, 0.72, 0.8 ), { color: BLUE, text: '사천 ⚔', dy: - 20 } );
				this.burst( 128.38, 34.8, t + 0.6, BLUE, F( u, 0.82, 0.87 ) );
				this.place( 'dangpo', F( u, 0.82, 0.9 ), { color: BLUE, text: '당포 ⚔', dy: 18 } );
				// cross out the supply route
				const k = F( u, 0.88, 0.98 );
				if ( k > 0 ) this.label( '✕', 126.27, 35.9, { color: BLUE, size: 46 * ( 1.4 - 0.4 * k ), alpha: k, dx: 0, dy: 0, align: 'center', weight: 900 } );
				this.caption( '남해를 지킨 수군', '1592. 5–6 · 옥포 · 사천 · 당포', F( u, 0.05, 0.2 ) );

			} ),
			shot( 9.5, '7월, 와키자카 야스하루가 이끄는 왜 수군 73척이 견내량에 모였다. 이순신은 좁은 물길 대신, 적을 넓은 한산도 앞바다로 끌어내기로 하였다.', [ V6, [ 128.47, 34.86, 6 ] ], ( u, t ) => {

				this.base( 0, 0 );
				this.fleet( 128.467, 34.965, 30, RED, F( u, 0.15, 0.3 ), 1.4, 0.006 );
				this.place( 'gyeonnae', F( u, 0.2, 0.3 ), { ...jp( 1 ), text: '견내량 — 왜선 73척', dx: 14 } );
				this.fleet( 128.42, 34.735, 18, BLUE, F( u, 0.35, 0.5 ), - 0.4, 0.007 );
				this.place( 'hansan', F( u, 0.35, 0.45 ), { color: BLUE, text: '한산도', dx: - 12, align: 'right' } );
				this.arrow( [ [ 128.466, 34.93 ], [ 128.462, 34.85 ], [ 128.455, 34.79 ] ], F( u, 0.55, 0.85 ), BLUE, 6 );
				this.label( '유인', 128.462, 34.86, { color: BLUE, size: 22, alpha: F( u, 0.6, 0.7 ), dx: 18, dy: 0, weight: 900 } );
				this.caption( '한산도로', '1592. 7. 8 · 결전의 날', F( u, 0.05, 0.2 ) );

			} ),
		];

	}

}
