/**
 * Fully synthesized sound (Web Audio) — no asset files needed.
 * Cannon booms, matchlock cracks, bow twangs, war drums (북) and ambient sea / wind.
 */
export class Sound {

	constructor() {

		this.ctx = null;
		this.master = null;
		this.ambient = null;
		this.muted = false;
		this.drumTimer = 0;
		this.drumStep = 0;
		this.drumOn = false;

	}

	unlock() {

		if ( this.ctx ) {

			if ( this.ctx.state === 'suspended' ) this.ctx.resume();
			return;

		}

		const AC = window.AudioContext || window.webkitAudioContext;
		if ( ! AC ) return;
		this.ctx = new AC();
		this.master = this.ctx.createGain();
		this.master.gain.value = 0.7;
		const comp = this.ctx.createDynamicsCompressor();
		comp.threshold.value = - 14;
		comp.ratio.value = 4;
		this.master.connect( comp ).connect( this.ctx.destination );

		const len = this.ctx.sampleRate * 2;
		this.noiseBuf = this.ctx.createBuffer( 1, len, this.ctx.sampleRate );
		const d = this.noiseBuf.getChannelData( 0 );
		for ( let i = 0; i < len; i ++ ) d[ i ] = Math.random() * 2 - 1;

	}

	toggleMute() {

		this.muted = ! this.muted;
		if ( this.master ) this.master.gain.value = this.muted ? 0 : 0.7;
		return this.muted;

	}

	_noise( dur, { type = 'lowpass', freq = 800, q = 0.7, gain = 1, attack = 0.002, when = 0, freqEnd = null } = {} ) {

		const c = this.ctx, t = c.currentTime + when;
		const src = c.createBufferSource();
		src.buffer = this.noiseBuf;
		src.playbackRate.value = 0.8 + Math.random() * 0.4;
		const f = c.createBiquadFilter();
		f.type = type; f.frequency.setValueAtTime( freq, t ); f.Q.value = q;
		if ( freqEnd ) f.frequency.exponentialRampToValueAtTime( freqEnd, t + dur );
		const g = c.createGain();
		g.gain.setValueAtTime( 0.0001, t );
		g.gain.exponentialRampToValueAtTime( gain, t + attack );
		g.gain.exponentialRampToValueAtTime( 0.0001, t + dur );
		src.connect( f ).connect( g ).connect( this.master );
		src.start( t, Math.random() );
		src.stop( t + dur + 0.05 );

	}

	_tone( dur, { type = 'sine', freq = 100, freqEnd = null, gain = 0.5, attack = 0.005, when = 0 } = {} ) {

		const c = this.ctx, t = c.currentTime + when;
		const o = c.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime( freq, t );
		if ( freqEnd ) o.frequency.exponentialRampToValueAtTime( freqEnd, t + dur );
		const g = c.createGain();
		g.gain.setValueAtTime( 0.0001, t );
		g.gain.exponentialRampToValueAtTime( gain, t + attack );
		g.gain.exponentialRampToValueAtTime( 0.0001, t + dur );
		o.connect( g ).connect( this.master );
		o.start( t );
		o.stop( t + dur + 0.05 );

	}

	_vol( distance ) {

		return distance === undefined ? 1 : Math.max( 0.04, Math.min( 1, 40 / ( distance + 20 ) ) );

	}

	cannon( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 1.6, { freq: 900, freqEnd: 120, gain: 0.9 * v } );
		this._tone( 0.7, { freq: 90, freqEnd: 30, gain: 0.9 * v } );
		this._noise( 0.12, { type: 'highpass', freq: 2500, gain: 0.35 * v } );

	}

	explosion( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 2.2, { freq: 600, freqEnd: 60, gain: 1.0 * v, attack: 0.01 } );
		this._tone( 1.0, { freq: 70, freqEnd: 25, gain: 0.8 * v } );

	}

	musket( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 0.25, { type: 'bandpass', freq: 1800, q: 0.8, gain: 0.5 * v } );
		this._noise( 0.5, { freq: 500, gain: 0.25 * v, when: 0.01 } );

	}

	splash( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 0.8, { type: 'bandpass', freq: 1200, freqEnd: 400, q: 0.6, gain: 0.35 * v, attack: 0.02 } );

	}

	wood( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 0.35, { type: 'bandpass', freq: 500, q: 2, gain: 0.6 * v } );
		this._tone( 0.2, { type: 'triangle', freq: 180, freqEnd: 90, gain: 0.3 * v } );

	}

	bowRelease( power = 1 ) {

		if ( ! this.ctx ) return;
		this._tone( 0.25, { type: 'triangle', freq: 220 + power * 120, freqEnd: 70, gain: 0.35 } );
		this._noise( 0.35, { type: 'bandpass', freq: 2600, freqEnd: 900, q: 1.5, gain: 0.25 } );

	}

	bowDraw() {

		if ( ! this.ctx ) return;
		this._noise( 0.5, { type: 'bandpass', freq: 700, freqEnd: 1100, q: 4, gain: 0.08, attack: 0.2 } );

	}

	arrowHit( distance ) {

		if ( ! this.ctx ) return;
		const v = this._vol( distance );
		this._noise( 0.12, { type: 'bandpass', freq: 900, q: 3, gain: 0.5 * v } );

	}

	rocket() {

		if ( ! this.ctx ) return;
		this._noise( 1.4, { type: 'bandpass', freq: 3000, freqEnd: 900, q: 0.7, gain: 0.25, attack: 0.05 } );

	}

	hurt() {

		if ( ! this.ctx ) return;
		this._tone( 0.3, { type: 'sawtooth', freq: 160, freqEnd: 80, gain: 0.15 } );

	}

	drum( strong = true, when = 0, vol = 1 ) {

		if ( ! this.ctx ) return;
		this._tone( strong ? 0.8 : 0.45, { freq: strong ? 95 : 120, freqEnd: 45, gain: ( strong ? 0.6 : 0.3 ) * vol, when } );
		this._noise( 0.1, { freq: 1500, gain: ( strong ? 0.2 : 0.1 ) * vol, when } );

	}

	gong() {

		if ( ! this.ctx ) return;
		[ 1, 2.76, 5.4 ].forEach( ( r, i ) => this._tone( 3.5, { freq: 110 * r, gain: 0.18 / ( i + 1 ), attack: 0.01 } ) );

	}

	fanfare() {

		if ( ! this.ctx ) return;
		// pentatonic (황종 계열) motif, like a 태평소 call
		const notes = [ 523, 587, 698, 784, 880, 784, 1046 ];
		notes.forEach( ( f, i ) => this._tone( 0.35, { type: 'sawtooth', freq: f, gain: 0.07, when: i * 0.16, attack: 0.03 } ) );
		this.drum( true, 0 ); this.drum( true, 0.48 ); this.drum( true, 0.96 );

	}

	/** start looping ambience: 'sea' or 'wind' */
	setAmbient( kind ) {

		if ( ! this.ctx ) return;
		if ( this.ambient ) {

			const a = this.ambient;
			a.gain.gain.setTargetAtTime( 0, this.ctx.currentTime, 0.4 );
			setTimeout( () => a.src.stop(), 2000 );
			this.ambient = null;

		}

		if ( ! kind ) return;
		const c = this.ctx;
		const src = c.createBufferSource();
		src.buffer = this.noiseBuf; src.loop = true;
		const f = c.createBiquadFilter();
		f.type = kind === 'sea' ? 'lowpass' : 'bandpass';
		f.frequency.value = kind === 'sea' ? 420 : 650;
		f.Q.value = kind === 'sea' ? 0.5 : 1.2;
		const lfo = c.createOscillator();
		lfo.frequency.value = kind === 'sea' ? 0.12 : 0.07;
		const lfoGain = c.createGain();
		lfoGain.gain.value = kind === 'sea' ? 220 : 380;
		lfo.connect( lfoGain ).connect( f.frequency );
		const g = c.createGain();
		g.gain.value = 0;
		g.gain.setTargetAtTime( kind === 'sea' ? 0.22 : 0.16, c.currentTime, 1 );
		src.connect( f ).connect( g ).connect( this.master );
		src.start(); lfo.start();
		this.ambient = { src, gain: g };

	}

	/** 장단 style battle drum loop */
	setDrums( on ) {

		this.drumOn = on;
		this.drumTimer = 0;
		this.drumStep = 0;

	}

	update( dt ) {

		if ( ! this.ctx || ! this.drumOn ) return;
		this.drumTimer -= dt;
		if ( this.drumTimer <= 0 ) {

			// 12-step pattern (중중모리 느낌)
			const pattern = [ 2, 0, 1, 0, 1, 1, 2, 0, 1, 0, 1, 0 ];
			const p = pattern[ this.drumStep % pattern.length ];
			if ( p ) this.drum( p === 2, 0, 0.45 );
			this.drumStep ++;
			this.drumTimer += 0.26;

		}

	}

}
