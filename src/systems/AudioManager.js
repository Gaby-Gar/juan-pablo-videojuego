export const AudioManager = {

    // =====================================
    // 1. ESTADO DEL SISTEMA DE AUDIO
    // =====================================

    currentMusic: null,
    currentMusicKey: null,

    musicVolume: 1,
    sfxVolume: 1,

    muted: false,

    pendingMusic: null,
    unlockHandler: null,

    // =====================================
    // 2. VOLÚMENES INDIVIDUALES DE MÚSICA
    // =====================================

    musicVolumes: {
        menu_theme: 0.50,
        intro_theme: 0.25,
        level_select_theme: 0.35,
        forest_theme: 0.45,
        mountain_theme: 0.45,
        castle_theme: 0.45,
        ending_victory: 0.50,
        ending_theme: 0.40
    },

    // =====================================
    // 3. VOLÚMENES INDIVIDUALES DE EFECTOS
    // =====================================

    sfxVolumes: {
        checkpoint: 0.85,
        chest_open: 0.90,
        coin: 0.85,
        dialogue_next: 0.65,
        double_jump: 0.70,
        game_over: 0.90,
        hurt: 0.85,
        jump: 0.65,
        letter_reveal: 0.80,
        level_complete: 0.90,
        magic_reveal: 0.85,
        platform_break: 0.80,
        sign_interact: 0.70,
        ui_click: 0.80,
        ui_denied: 0.75,
        ui_hover: 0.45,
        boss_defeat: 0.85,
        boss_hit: 0.75,
        boss_shoot: 0.40
    },

    // =====================================
    // 4. REPRODUCIR MÚSICA
    // =====================================

    playMusic(scene, key, options = {}) {

        if (!scene.cache.audio.exists(key)) {
            console.warn(`Música no encontrada: ${key}`);
            return null;
        }

        // Evitar canciones duplicadas.
        if (
            this.currentMusicKey === key &&
            this.currentMusic &&
            this.currentMusic.isPlaying
        ) {
            return this.currentMusic;
        }

        this.stopMusic();

        // Esperar la interacción del usuario
        // si el navegador bloquea el audio.
        if (scene.sound.locked) {

            const manager = scene.sound;

            this.pendingMusic = {
                scene,
                key,
                options,
                manager
            };

            this.unlockHandler = () => {

                const pending = this.pendingMusic;

                this.pendingMusic = null;
                this.unlockHandler = null;

                if (pending && pending.scene.sys.isActive()) {

                    this.playMusic(
                        pending.scene,
                        pending.key,
                        pending.options
                    );
                }
            };

            manager.once(
                'unlocked',
                this.unlockHandler
            );

            return null;
        }

        const volume = this.getMusicVolume(key);

        const music = scene.sound.add(key, {
            loop: options.loop ?? true,
            volume: volume,
            mute: this.muted
        });

        this.currentMusic = music;
        this.currentMusicKey = key;

        // Permite ejecutar una acción al terminar
        // una pista que no se reproduce en bucle.
        music.once('complete', () => {

            if (this.currentMusic !== music) {
                return;
            }

            this.currentMusic = null;
            this.currentMusicKey = null;

            music.destroy();

            if (
                typeof options.onComplete === 'function' &&
                scene.sys.isActive()
            ) {
                options.onComplete();
            }
        });

        music.play();

        return music;
    },

    // =====================================
    // 5. DETENER MÚSICA
    // =====================================

    stopMusic() {

        // Cancelar música pendiente de desbloqueo.
        if (this.pendingMusic && this.unlockHandler) {

            this.pendingMusic.manager.off(
                'unlocked',
                this.unlockHandler
            );
        }

        this.pendingMusic = null;
        this.unlockHandler = null;

        if (this.currentMusic) {

            const music = this.currentMusic;

            this.currentMusic = null;
            this.currentMusicKey = null;

            music.stop();
            music.destroy();
        }

        this.currentMusicKey = null;
    },

    // =====================================
    // 6. REPRODUCIR EFECTOS DE SONIDO
    // =====================================

    playSFX(scene, key, options = {}) {

        if (this.muted || scene.sound.locked) {
            return;
        }

        if (!scene.cache.audio.exists(key)) {
            console.warn(`Efecto no encontrado: ${key}`);
            return;
        }

        const baseVolume =
            options.volume ??
            this.sfxVolumes[key] ??
            0.70;

        const volume = this.clampVolume(
            baseVolume * this.sfxVolume
        );

        scene.sound.play(key, {
            volume: volume,
            loop: false
        });
    },

    // =====================================
    // 7. CONTROL DE VOLÚMENES
    // =====================================

    clampVolume(value) {

        return Math.max(
            0,
            Math.min(1, value)
        );
    },

    getMusicVolume(key) {

        const baseVolume =
            this.musicVolumes[key] ?? 0.40;

        return this.clampVolume(
            baseVolume * this.musicVolume
        );
    },

    setMusicVolume(value) {

        this.musicVolume =
            this.clampVolume(value);

        if (this.currentMusic) {

            this.currentMusic.setVolume(
                this.getMusicVolume(
                    this.currentMusicKey
                )
            );
        }
    },

    setSFXVolume(value) {

        this.sfxVolume =
            this.clampVolume(value);
    },

    // =====================================
    // 8. SILENCIAR EL AUDIO
    // =====================================

    setMuted(value) {

        this.muted = Boolean(value);

        if (this.currentMusic) {
            this.currentMusic.setMute(this.muted);
        }
    },

    toggleMute() {

        this.setMuted(!this.muted);

        return this.muted;
    }
};