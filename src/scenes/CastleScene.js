import Phaser from 'phaser';
import { Player } from '../entities/Player.js';
import { Slime } from '../entities/Slime.js';
import { CoinManager } from '../systems/CoinManager.js';
import { GameState } from '../systems/GameState.js';
import { GameHUD } from '../ui/GameHUD.js';
import { AudioManager } from '../systems/AudioManager.js';

export class CastleScene extends Phaser.Scene {

    constructor() {
        super('CastleScene');
    }

    // =====================================
    // CARGA DE RECURSOS DEL JEFE FINAL
    // =====================================

    preload() {
        const base = `${import.meta.env.BASE_URL}assets/`;

        for (const state of [
            'idle',
            'move',
            'attack',
            'hurt',
            'defeated'
        ]) {
            const key = `slime-king-${state}`;

            if (!this.textures.exists(key)) {
                this.load.image(
                    key,
                    `${base}enemies/slime_king_${state}.png`
                );
            }
        }

        if (!this.textures.exists('slime-king-projectile')) {
            this.load.image(
                'slime-king-projectile',
                `${base}objects/slime_king_projectile.png`
            );
        }
    }

    // =====================================
    // CONFIGURACIÓN GENERAL
    // =====================================

    create(data = {}) {

        this.worldWidth = 6240;
        this.worldHeight = 800;

        GameState.startLevel(3);
        AudioManager.playMusic(this, 'castle_theme');

        this.isInvulnerable = false;
        this.isRestarting = false;
        this.levelComplete = false;

        this.bossIntroPlaying = false;
        this.bossIntroSeen = false;

        // Determinar desde dónde comienza Juan.
        this.retryBoss = data.retryBoss === true;

        this.checkpointX = this.retryBoss
            ? 4970
            : 100;
        this.messageTimer = null;

        this.movingPlatforms = [];
        this.slimes = [];

        this.physics.world.resume();

        this.physics.world.setBounds(
            0,
            0,
            this.worldWidth,
            this.worldHeight
        );

        this.physics.world.setBoundsCollision(
            true, true, true, false
        );

        this.cameras.main.resetFX();

        this.cameras.main.setBounds(
            0,
            0,
            this.worldWidth,
            540
        );

        this.cameras.main.setScroll(0, 0);

        this.createBackground();
        this.createPlatforms();

        // Extensión del castillo.
        this.addPlatform(
            5620, 510, 1240, 60, 0x625b6e
        );

        // Plataformas de la arena.
        for (const [x, y, w] of [
            [5160, 395, 120],
            [5380, 325, 115],
            [5480, 395, 115],
            [5700, 325, 115],
            [5830, 395, 120]
        ]) {
            this.addPlatform(
                x, y, w, 22, 0x94839c
            );
        }

        this.createLava();
        this.createPlayer();
        this.createCoins();
        this.createEnemies();
        this.createSpikes();
        this.createSigns();
        this.createChest();
        this.createInterface();
        this.createBossArena();

        this.hud = new GameHUD(this);

        this.interactKey = this.input.keyboard.addKey(
            Phaser.Input.Keyboard.KeyCodes.E
        );

        this.cameras.main.startFollow(
            this.player,
            true,
            0.08,
            0.08
        );

        this.cameras.main.fadeIn(
            500, 0, 0, 0
        );

        // Regresar a la selección de niveles.
        const exitCastle = () => {

            if (
                this.isRestarting ||
                this.levelComplete ||
                this.bossIntroPlaying
            ) {
                return;
            }

            GameState.saveCurrentProgress();

            AudioManager.playSFX(this, 'ui_click');
            AudioManager.stopMusic();

            this.scene.start('LevelSelectScene');
        };

        this.input.keyboard.on(
            'keydown-ESC',
            exitCastle
        );

        // Evitar eventos duplicados al reiniciar.
        this.events.once('shutdown', () => {
            this.input.keyboard.off(
                'keydown-ESC',
                exitCastle
            );
        });
    }

    // =====================================
    // 1. AMBIENTACIÓN
    // =====================================

    createBackground() {

        this.cameras.main.setBackgroundColor(
            '#211d33'
        );

        const background = this.add.tileSprite(
            0,
            0,
            this.worldWidth,
            540,
            'castle-background'
        )
        .setOrigin(0, 0)
        .setDepth(-20);

        const texture = this.textures
            .get('castle-background')
            .getSourceImage();

        const scale = 540 / texture.height;

        background.setTileScale(scale, scale);

        this.add.text(
            1460,
            90,
            'TORRE DE LAS PRUEBAS',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '25px',
                fontStyle: 'bold',
                color: '#f5e6c8',
                stroke: '#211d30',
                strokeThickness: 5
            }
        ).setDepth(-2);

        this.add.text(
            5480,
            165,
            'CÁMARA DEL REY',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '30px',
                fontStyle: 'bold',
                color: '#ffe4a8',
                stroke: '#211d30',
                strokeThickness: 6
            }
        )
        .setOrigin(0.5)
        .setDepth(-2);
    }

    // =====================================
    // 2. PLATAFORMAS ESTÁTICAS
    // =====================================

    addPlatform(x, y, width, height, color) {

        const object = this.add.rectangle(
            x, y, width, height, color, 0
        );

        this.physics.add.existing(
            object,
            true
        );

        this.platforms.add(object);

        if (height === 60) {

            const ground = this.add.tileSprite(
                x - width / 2,
                y - height / 2,
                width,
                height,
                'castle-ground'
            )
            .setOrigin(0, 0)
            .setDepth(1);

            const texture = this.textures
                .get('castle-ground')
                .getSourceImage();

            const scale = height / texture.height;

            ground.setTileScale(
                scale,
                scale
            );

        } else {

            this.add.image(
                x,
                y,
                'castle-platform'
            )
            .setDisplaySize(width, height)
            .setDepth(1);
        }

        return object;
    }

    createPlatforms() {

        this.platforms =
            this.physics.add.staticGroup();

        this.movingPlatforms = [];

        // =================================
        // SUELO PRINCIPAL
        // =================================

        this.addPlatform(
            325, 510, 650, 60, 0x625b6e
        );

        this.addPlatform(
            2475, 510, 2450, 60, 0x625b6e
        );

        this.addPlatform(
            4650, 510, 700, 60, 0x625b6e
        );

        // =================================
        // ZONA 1: PRIMER FOSO
        // =================================

        this.addPlatform(
            450, 405, 145, 22, 0x94839c
        );

        this.addMovingPlatform({
            x: 740,
            y: 420,
            width: 180,
            minX: 740,
            maxX: 1150,
            minY: 420,
            maxY: 420,
            speed: 105
        });

        this.addPlatform(
            1320, 405, 145, 22, 0x94839c
        );

        // =================================
        // ZONA 2: ASCENSOR VERTICAL
        // =================================

        this.addMovingPlatform({
            x: 1660,
            y: 420,
            width: 165,
            minX: 1660,
            maxX: 1660,
            minY: 235,
            maxY: 420,
            speed: 55
        });

        // =================================
        // TORRE SUPERIOR
        // =================================

        this.addPlatform(
            1840, 205, 105, 22, 0x94839c
        );

        this.addPlatform(
            2080, 165, 105, 22, 0x94839c
        );

        this.addPlatform(
            2320, 125, 105, 22, 0x94839c
        );

        this.addPlatform(
            2560, 165, 105, 22, 0x94839c
        );

        this.addPlatform(
            2800, 225, 105, 22, 0x94839c
        );

        this.addPlatform(
            3040, 335, 120, 22, 0x94839c
        );

        // =================================
        // ZONA 3: CORREDOR DE FUEGO
        // =================================

        this.addPlatform(
            3520, 380, 120, 22, 0x94839c
        );

        // =================================
        // ZONA 4: SEGUNDO FOSO
        // =================================

        this.addMovingPlatform({
            x: 3790,
            y: 420,
            width: 180,
            minX: 3790,
            maxX: 4210,
            minY: 420,
            maxY: 420,
            speed: 115
        });

        // =================================
        // ZONA 5: CÁMARA FINAL ORIGINAL
        // =================================

        this.addPlatform(
            4510, 365, 190, 22, 0x94839c
        );

        this.addPlatform(
            4720, 405, 135, 22, 0x94839c
        );
    }

    // =====================================
    // 3. PLATAFORMAS MÓVILES
    // =====================================

    addMovingPlatform(config) {

        const object = this.add.rectangle(
            config.x,
            config.y,
            config.width,
            22,
            0x5da7ba,
            0
        );

        this.physics.add.existing(
            object,
            true
        );

        this.platforms.add(object);

        const visual = this.add.image(
            config.x,
            config.y - 11,
            'castle-moving-platform'
        )
        .setOrigin(0.5, 0)
        .setDisplaySize(config.width, 36)
        .setDepth(2);

        const magicParticles = [];

        for (let i = 0; i < 5; i++) {

            const particle = this.add.rectangle(
                config.x,
                config.y,
                3,
                3,
                i % 2 === 0
                    ? 0xc56cff
                    : 0xf2d0ff
            ).setDepth(3);

            magicParticles.push({
                object: particle,

                offsetX: Phaser.Math.Between(
                    -Math.floor(config.width * 0.35),
                    Math.floor(config.width * 0.35)
                ),

                offsetY: Phaser.Math.Between(20, 35),

                phase: Phaser.Math.FloatBetween(
                    0,
                    Math.PI * 2
                )
            });
        }

        this.movingPlatforms.push({
            object,
            visual,
            magicParticles,
            minX: config.minX,
            maxX: config.maxX,
            minY: config.minY,
            maxY: config.maxY,
            speed: config.speed,
            direction: 1
        });
    }

    updateMovingPlatforms(delta) {

        const dt = Math.min(delta, 50) / 1000;

        for (const platform of this.movingPlatforms) {

            const object = platform.object;

            const oldX = object.x;
            const oldY = object.y;

            const movingHorizontally =
                platform.minX !== platform.maxX;

            if (movingHorizontally) {

                object.x +=
                    platform.speed *
                    platform.direction *
                    dt;

                if (object.x >= platform.maxX) {
                    object.x = platform.maxX;
                    platform.direction = -1;
                }

                if (object.x <= platform.minX) {
                    object.x = platform.minX;
                    platform.direction = 1;
                }

            } else {

                object.y -=
                    platform.speed *
                    platform.direction *
                    dt;

                if (object.y <= platform.minY) {
                    object.y = platform.minY;
                    platform.direction = -1;
                }

                if (object.y >= platform.maxY) {
                    object.y = platform.maxY;
                    platform.direction = 1;
                }
            }

            const dx = object.x - oldX;
            const dy = object.y - oldY;

            const playerBottom =
                this.player.body.bottom;

            const platformTop =
                oldY - 11;

            const standingOnPlatform =
                this.player.body.blocked.down &&
                this.player.body.velocity.y >= 0 &&
                Math.abs(
                    playerBottom - platformTop
                ) < 8 &&
                Math.abs(
                    this.player.x - oldX
                ) < object.width / 2 + 10;

            if (
                standingOnPlatform &&
                !this.isRestarting &&
                !this.levelComplete
            ) {
                this.player.x += dx;
                this.player.y += dy;
            }

            object.body.updateFromGameObject();

            platform.visual.setPosition(
                object.x,
                object.y - 11
            );

            platform.magicParticles.forEach(magic => {

                const wave =
                    this.time.now * 0.004 +
                    magic.phase;

                magic.object.setPosition(
                    object.x + magic.offsetX,
                    object.y + magic.offsetY +
                    Math.sin(wave) * 4
                );

                magic.object.setAlpha(
                    0.35 +
                    (Math.sin(wave) + 1) * 0.325
                );
            });
        }
    }

    // =====================================
    // 4. LAVA
    // =====================================

    createLava() {

        this.lavaZones = [
            {
                left: 650,
                right: 1250
            },
            {
                left: 3700,
                right: 4300
            }
        ];

        this.lavaVisuals = [];

        this.lavaZones.forEach(zone => {

            const width =
                zone.right - zone.left;

            this.add.rectangle(
                zone.left,
                485,
                width,
                130,
                0x9e180c
            )
            .setOrigin(0, 0)
            .setDepth(-1);

            const lava = this.add.tileSprite(
                zone.left,
                480,
                width,
                60,
                'castle-lava'
            )
            .setOrigin(0, 0)
            .setDepth(0);

            const texture = this.textures
                .get('castle-lava')
                .getSourceImage();

            const scale =
                60 / texture.height;

            lava.setTileScale(
                scale,
                scale
            );

            this.lavaVisuals.push(lava);

            for (let i = 0; i < 8; i++) {

                const x = Phaser.Math.Between(
                    zone.left + 15,
                    zone.right - 15
                );

                const spark = this.add.rectangle(
                    x,
                    480,
                    3,
                    3,
                    i % 2 === 0
                        ? 0xffb52e
                        : 0xffe16a
                )
                .setDepth(2)
                .setAlpha(0);

                this.tweens.add({
                    targets: spark,

                    y: 450,

                    alpha: {
                        from: 0.85,
                        to: 0
                    },

                    duration: Phaser.Math.Between(
                        700, 1300
                    ),

                    delay: Phaser.Math.Between(
                        0, 1800
                    ),

                    repeat: -1,

                    repeatDelay: Phaser.Math.Between(
                        400, 1200
                    ),

                    ease: 'Sine.easeOut'
                });
            }
        });
    }

    updateLavaVisuals(delta) {

        const dt =
            Math.min(delta, 50) / 1000;

        this.lavaVisuals.forEach(lava => {
            lava.tilePositionX += 12 * dt;
        });
    }

    checkLava() {

        if (
            this.isInvulnerable ||
            this.isRestarting ||
            this.levelComplete ||
            this.bossIntroPlaying
        ) {
            return;
        }

        const body = this.player.body;

        const touchingLava =
            this.lavaZones.some(zone => {

                const overlapsHorizontally =
                    body.right > zone.left + 8 &&
                    body.left < zone.right - 8;

                const fallingIntoPit =
                    body.bottom >= 485;

                return (
                    overlapsHorizontally &&
                    fallingIntoPit
                );
            });

        if (touchingLava) {
            this.damagePlayer(null, 'lava');
        }
    }

    // =====================================
    // 5. JUGADOR
    // =====================================

   createPlayer() {

        this.player = new Player(
            this,
            this.checkpointX,
            400
        );

        this.player.setDoubleJump(false);

        this.player.setDepth(10);

        this.physics.add.collider(
            this.player,
            this.platforms
        );
    }

    // =====================================
    // 6. DIEZ MONEDAS
    // =====================================

    createCoins() {

        this.coinManager = new CoinManager(
            this,
            this.player
        );

        const positions = [

            [450, 360],

            [940, 335],

            [1840, 160],
            [2080, 120],
            [2320, 80],
            [2560, 120],
            [2800, 180],

            [3040, 290],

            [4000, 335],

            [4720, 360]

        ];

        positions.forEach(
            ([x, y], index) => {

                this.coinManager.createCoin(
                    `castle-${index + 1}`,
                    x,
                    y
                );
            }
        );
    }

    // =====================================
    // 7. SLIMES DE FUEGO
    // =====================================

    createEnemies() {

        this.slimes = [];

        const createFireSlime = (
            x,
            left,
            right,
            y = 440
        ) => {

            const slime = new Slime(
                this,
                x,
                y,
                left,
                right
            );

            slime.setTint(0xff6833);
            slime.setDepth(4);

            this.physics.add.collider(
                slime,
                this.platforms
            );

            this.physics.add.overlap(
                this.player,
                slime,
                (player, enemy) => {

                    this.damagePlayer(
                        enemy,
                        'slime'
                    );
                }
            );

            this.slimes.push(slime);
        };

        // Slime 1.
        createFireSlime(
            1530,
            1400,
            1880
        );

        // Slime 2.
        createFireSlime(
            3260,
            3180,
            3680
        );

        // Slime 3.
        createFireSlime(
            4510,
            4450,
            4570,
            310
        );
    }

    // =====================================
    // 8. PINCHOS
    // =====================================

    createSpikes() {

        this.spikes =
            this.physics.add.staticGroup();

        const createSpikeGroup = (
            startX,
            count
        ) => {

            for (let i = 0; i < count; i++) {

                const x =
                    startX + i * 24;

                this.add.image(
                    x,
                    480,
                    'castle-spike'
                )
                .setOrigin(0.5, 1)
                .setDisplaySize(24, 32)
                .setDepth(3);

                const hitbox =
                    this.add.rectangle(
                        x,
                        463,
                        18,
                        26,
                        0xff0000,
                        0
                    );

                this.physics.add.existing(
                    hitbox,
                    true
                );

                this.spikes.add(hitbox);
            }
        };

        createSpikeGroup(1900, 9);
        createSpikeGroup(2450, 9);
        createSpikeGroup(4310, 6);

        this.physics.add.overlap(
            this.player,
            this.spikes,
            () => {

                this.damagePlayer(
                    null,
                    'spikes'
                );
            }
        );
    }

    // =====================================
    // 9. CARTELES
    // =====================================

    createSigns() {

        this.signs = [
            {
                x: 170,

                text:
                    'Última audiencia:\n' +
                    'Las plataformas encantadas se mueven.\n' +
                    'Calcula bien tus saltos.'
            },
            {
                x: 3400,

                text:
                    'El veredicto está cerca.\n' +
                    'Necesitas las 30 monedas\n' +
                    'para abrir el cofre.'
            },
            {
                x: 4900,

                text:
                    '¡La última prueba te espera!\n' +
                    'Derrota al Rey de los Slimes.\n' +
                    'Salta sobre su cabeza y esquiva sus ataques.'
            }
        ];

        this.signs.forEach(sign => {

            this.add.image(
                sign.x,
                480,
                'sign'
            )
            .setOrigin(0.5, 1)
            .setDisplaySize(72, 104)
            .setDepth(2);
        });
    }

    // =====================================
    // 10. COFRE FINAL
    // =====================================

    createChest() {

        this.chestX = 6120;

        this.chest = this.add.image(
            this.chestX,
            475,
            'chest-closed'
        );

        this.chest
            .setOrigin(0.5, 1)
            .setDisplaySize(96, 96)
            .setDepth(5);

        this.add.text(
            this.chestX,
            365,
            'COFRE FINAL',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '19px',
                fontStyle: 'bold',
                color: '#ffe4a8',
                stroke: '#211d30',
                strokeThickness: 4
            }
        )
        .setOrigin(0.5)
        .setDepth(6);
    }

    // =====================================
    // 11. INTERFAZ
    // =====================================

    createInterface() {

        // Título inicial del castillo.
        this.titleContainer = this.add.container(
            480,
            105
        )
        .setScrollFactor(0)
        .setDepth(110);

        const titleShadow = this.add.rectangle(
            0, 4, 610, 48, 0x10101a, 0.55
        );

        const titleBackground = this.add.rectangle(
            0, 0, 610, 48, 0x211d30, 0.95
        )
        .setStrokeStyle(2, 0xd6a14d);

        const titleInnerBorder = this.add.rectangle(
            0, 0, 598, 36, 0x211d30, 0
        )
        .setStrokeStyle(1, 0x766079);

        const title = this.add.text(
            0,
            0,
            'CASTILLO DEL ÚLTIMO VEREDICTO',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '26px',
                fontStyle: 'bold',
                color: '#f5e6c8',
                stroke: '#171421',
                strokeThickness: 3
            }
        ).setOrigin(0.5);

        this.titleContainer.add([
            titleShadow,
            titleBackground,
            titleInnerBorder,
            title
        ]);

        this.time.delayedCall(3500, () => {

            this.tweens.add({
                targets: this.titleContainer,
                alpha: 0,
                duration: 500,

                onComplete: () => {
                    this.titleContainer.setVisible(false);
                }
            });
        });

        // Panel de mensajes.
        this.messageContainer = this.add.container(
            480,
            145
        )
        .setScrollFactor(0)
        .setDepth(200)
        .setVisible(false);

        this.messageShadow = this.add.rectangle(
            4, 5, 560, 120, 0x10101a, 0.6
        );

        this.messageBackground = this.add.rectangle(
            0, 0, 560, 120, 0x30283d, 0.97
        )
        .setStrokeStyle(3, 0xd6a14d);

        this.messageInnerBorder = this.add.rectangle(
            0, 0, 548, 108, 0x30283d, 0
        )
        .setStrokeStyle(1, 0x806b79);

        this.messageCorners = [];

        for (let i = 0; i < 4; i++) {

            const corner = this.add.rectangle(
                0, 0, 6, 6, 0xffd166
            );

            this.messageCorners.push(corner);
        }

        this.message = this.add.text(
            0,
            0,
            '',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '21px',
                color: '#f5e6c8',
                align: 'center',
                lineSpacing: 6,
                wordWrap: {
                    width: 660
                }
            }
        ).setOrigin(0.5);

        this.messageContainer.add([
            this.messageShadow,
            this.messageBackground,
            this.messageInnerBorder,
            ...this.messageCorners,
            this.message
        ]);
    }

    // =====================================
    // MOSTRAR MENSAJES
    // =====================================

    showMessage(text, duration = 3000) {

        if (this.messageTimer) {
            this.messageTimer.remove();
            this.messageTimer = null;
        }

        this.tweens.killTweensOf(
            this.messageContainer
        );

        this.message.setText(text);

        const width = Math.max(
            330,
            Math.min(
                720,
                this.message.width + 54
            )
        );

        const height =
            this.message.height + 34;

        this.messageBackground.setSize(
            width,
            height
        );

        this.messageShadow.setSize(
            width,
            height
        );

        this.messageInnerBorder.setSize(
            width - 12,
            height - 12
        );

        const cornerPositions = [
            [-width / 2 + 8, -height / 2 + 8],
            [width / 2 - 8, -height / 2 + 8],
            [-width / 2 + 8, height / 2 - 8],
            [width / 2 - 8, height / 2 - 8]
        ];

        this.messageCorners.forEach(
            (corner, index) => {

                corner.setPosition(
                    cornerPositions[index][0],
                    cornerPositions[index][1]
                );
            }
        );

        const top = this.titleContainer.visible
            ? 145
            : this.bossActive
                ? 100
                : 78;

        this.messageContainer.setPosition(
            480,
            top + height / 2
        );

        this.messageContainer
            .setVisible(true)
            .setAlpha(0)
            .setScale(0.97);

        this.tweens.add({
            targets: this.messageContainer,
            alpha: 1,
            scale: 1,
            duration: 180,
            ease: 'Sine.easeOut'
        });

        this.messageTimer =
            this.time.delayedCall(
                duration,
                () => {

                    this.tweens.add({
                        targets: this.messageContainer,
                        alpha: 0,
                        duration: 180,

                        onComplete: () => {

                            this.messageContainer
                                .setVisible(false);
                        }
                    });

                    this.messageTimer = null;
                }
            );
    }

    // =====================================
    // 12. PUNTOS DE CONTROL
    // =====================================

    updateCheckpoint() {

        const checkpoints = [
            {
                x: 1300,
                threshold: 1300
            },
            {
                x: 3100,
                threshold: 3100
            }
        ];

        for (const point of checkpoints) {

            if (
                this.player.x >= point.threshold &&
                this.checkpointX < point.x
            ) {

                this.checkpointX = point.x;

                AudioManager.playSFX(
                    this,
                    'checkpoint'
                );

                this.showMessage(
                    '¡Punto de control alcanzado!',
                    1300
                );
            }
        }
    }

    // =====================================
    // 13. SISTEMA DE DAÑO CORREGIDO
    // =====================================

    damagePlayer(enemy = null, cause = 'fall') {

        if (
            this.isInvulnerable ||
            this.isRestarting ||
            this.levelComplete ||
            this.bossIntroPlaying
        ) {
            return;
        }

        this.isInvulnerable = true;

        // Durante el combate, eliminar proyectiles
        // y detener temporalmente al jefe.
        if (this.bossActive) {

            // Eliminar los proyectiles anteriores.
            this.clearBossShots();
        }

        const lives = GameState.loseLife();

        this.events.emit('livesChanged');

        // =====================================
        // DERROTA COMPLETA
        // =====================================

        if (lives <= 0) {

            this.isRestarting = true;

            // Comprobar si Juan perdió durante el combate.
            const diedDuringBoss = this.bossActive;

            this.bossIntroPlaying = false;

            // Detener todos los enemigos.
            this.freezeCastleEnemies();

            // Eliminar cualquier ataque pendiente.
            this.clearBossShots();

            // Mostrar la derrota en una posición segura.
            if (
                cause === 'lava' ||
                cause === 'fall'
            ) {

                this.player.body.reset(
                    this.checkpointX,
                    448
                );

                this.cameras.main.centerOn(
                    this.player.x,
                    this.player.y
                );
            }

            // Detener animaciones anteriores.
            this.tweens.killTweensOf(
                this.player
            );

            this.player.setAlpha(1);

            this.player.setVelocity(0, 0);

            this.player.playDeath();

            AudioManager.playSFX(
                this,
                'game_over'
            );

            this.showMessage(
                'CASO ARCHIVADO\n' +
                (
                    diedDuringBoss
                        ? 'Reintentando el combate...'
                        : 'Reintentando el castillo...'
                ),
                1500
            );

            // Reiniciar SIEMPRE todo el castillo.
            this.time.delayedCall(1500, () => {

                this.cameras.main.resetFX();

                this.cameras.main.fadeOut(
                    450, 0, 0, 0
                );

                this.time.delayedCall(500, () => {

                    AudioManager.stopMusic();

                    this.physics.world.resume();

                    // Si murió contra el jefe, conservar las monedas.
                    if (diedDuringBoss) {
                        GameState.saveCurrentProgress();
                    }

                    // Recuperar las vidas.
                    GameState.restartLevel();

                    // Reiniciar desde la posición correspondiente.
                    this.scene.restart({
                        retryBoss: diedDuringBoss
                    });
                });
            });

            return;
        }

        // =====================================
        // PÉRDIDA DE UNA VIDA
        // =====================================

        this.player.playHurt();

        AudioManager.playSFX(
            this,
            'hurt'
        );

        if (
            cause === 'slime' &&
            enemy
        ) {

            const direction =
                this.player.x < enemy.x
                    ? -1
                    : 1;

            this.player.setVelocity(
                direction * 220,
                -250
            );

        } else {

            // Regresar al último checkpoint.
            // Durante el jefe será el de la arena.
            this.player.body.reset(
                this.checkpointX,
                400
            );

            this.player.setVelocity(0, 0);
            this.player.jumpsUsed = 0;
            this.player.wasGrounded = false;
        }

        // Invulnerabilidad temporal.
        this.tweens.add({
            targets: this.player,
            alpha: 0.3,
            duration: 120,
            yoyo: true,
            repeat: 7,

            onComplete: () => {

                this.player.setAlpha(1);

                this.isInvulnerable = false;
            }
        });
    }

    // =====================================
    // 14. INTERACCIÓN CON EL COFRE
    // =====================================

    interactWithChest() {

        if (
            this.levelComplete ||
            this.isRestarting ||
            this.bossIntroPlaying
        ) {
            return;
        }

        if (!this.bossDefeated) {

            AudioManager.playSFX(
                this,
                'ui_denied'
            );

            this.showMessage(
                'EL COFRE ESTÁ PROTEGIDO\n' +
                'Primero debes derrotar al Rey de los Slimes.',
                3000
            );

            return;
        }

        if (!GameState.canOpenChest()) {

            AudioManager.playSFX(
                this,
                'ui_denied'
            );

            const missing =
                30 - GameState.totalCoins;

            this.showMessage(
                'EL COFRE ESTÁ CERRADO\n' +
                `Tienes ${GameState.totalCoins}/30 monedas.\n` +
                `Te faltan ${missing} monedas.\n` +
                'Debes regresar por las pruebas perdidas.',
                5000
            );

            return;
        }

        this.completeCastle();
    }

    // =====================================
    // 15. COMPLETAR EL CASTILLO
    // =====================================

    completeCastle() {

        if (this.levelComplete) {
            return;
        }

        this.levelComplete = true;

        this.freezeCastleEnemies();

        GameState.completeLevel();

        this.player.playVictory();

        this.chest.setTexture(
            'chest-closed'
        );

        this.createChestEffect();

        AudioManager.playSFX(
            this,
            'magic_reveal'
        );

        this.chest.setTintFill(0xffe4a8);

        this.time.delayedCall(180, () => {
            this.chest.clearTint();
        });

        this.time.delayedCall(360, () => {
            this.chest.setTintFill(0xffe4a8);
        });

        this.time.delayedCall(540, () => {
            this.chest.clearTint();
        });

        this.showMessage(
            '¡REGALO ENCONTRADO!\n' +
            'Has reunido las 30 monedas.\n' +
            '¡El caso ha sido resuelto!',
            2000
        );

        this.time.delayedCall(2000, () => {

            AudioManager.stopMusic();

            this.scene.start('EndingScene');
        });
    }

    // =====================================
    // EFECTOS DEL COFRE
    // =====================================

    createChestEffect() {

        const colors = [
            0xffd700,
            0xffe58a,
            0xfff4c2,
            0xf3a54a
        ];

        for (let i = 0; i < 24; i++) {

            const particle = this.add.rectangle(
                this.chestX +
                    Phaser.Math.Between(-25, 25),

                425,

                Phaser.Math.Between(3, 6),

                Phaser.Math.Between(3, 6),

                Phaser.Utils.Array.GetRandom(colors)
            );

            particle.setDepth(15);

            this.tweens.add({
                targets: particle,

                x: particle.x +
                    Phaser.Math.Between(-90, 90),

                y: particle.y -
                    Phaser.Math.Between(50, 130),

                alpha: 0,

                angle: Phaser.Math.Between(
                    -180, 180
                ),

                scale: 0.2,

                duration: Phaser.Math.Between(
                    600, 1400
                ),

                ease: 'Quad.easeOut',

                onComplete: () => {
                    particle.destroy();
                }
            });
        }

        const glow = this.add.circle(
            this.chestX,
            425,
            35,
            0xffd166,
            0.35
        ).setDepth(4);

        this.tweens.add({
            targets: glow,
            scale: 2.5,
            alpha: 0,
            duration: 1000,
            ease: 'Sine.easeOut',

            onComplete: () => {
                glow.destroy();
            }
        });
    }

    // =====================================
    // 16. JEFE FINAL: REY DE LOS SLIMES
    // =====================================

    createBossArena() {

        this.bossHP = 10;

        this.bossActive = false;
        this.bossDefeated = false;

        this.bossDirection = -1;

        this.bossHurtUntil = 0;
        this.bossAttackUntil = 0;
        this.bossNextAttack = 0;
        this.bossResumeAt = 0;
        this.bossContactProtectionUntil = 0;

        // Grupo de proyectiles.
        this.bossShots = this.physics.add.group({
            allowGravity: false
        });

        // =====================================
        // CUERPO FÍSICO DEL JEFE
        // =====================================

        this.bossBody = this.add.rectangle(
            5680,
            425,
            120,
            110,
            0xff0000,
            0
        );

        this.physics.add.existing(
            this.bossBody
        );

        this.bossBody.body.setAllowGravity(false);

        this.bossBody.body.enable = false;

        // =====================================
        // IMAGEN DEL JEFE
        // =====================================

        this.bossVisual = this.add.image(
            5680,
            482,
            'slime-king-idle'
        )
        .setOrigin(0.5, 1)
        .setDisplaySize(128, 128)
        .setDepth(8);

        // Contacto con el jefe.
        this.physics.add.overlap(
            this.player,
            this.bossBody,
            () => {
                this.hitBoss();
            }
        );

        // Contacto con los proyectiles.
        this.physics.add.overlap(
            this.player,
            this.bossShots,
            (player, shot) => {

                if (
                    !this.bossActive ||
                    this.bossIntroPlaying ||
                    this.isInvulnerable ||
                    this.isRestarting ||
                    this.levelComplete ||
                    !shot.active
                ) {
                    return;
                }

                shot.destroy();

                this.damagePlayer(
                    null,
                    'boss'
                );
            }
        );

        // =====================================
        // PUERTAS DE LA ARENA
        // =====================================

        this.bossEntry = this.makeBossGate(
            5008,
            false
        );

        this.bossExit = this.makeBossGate(
            5950,
            true
        );

        // =====================================
        // BARRA DE VIDA
        // =====================================

        this.bossHUD = this.add.container(
            480,
            65
        )
        .setScrollFactor(0)
        .setDepth(120)
        .setVisible(false);

        const background = this.add.rectangle(
            0,
            0,
            360,
            40,
            0x211d30,
            0.97
        )
        .setStrokeStyle(2, 0xd6a14d);

        const name = this.add.text(
            0,
            -10,
            'REY DE LOS SLIMES',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '16px',
                fontStyle: 'bold',
                color: '#ffe4a8'
            }
        ).setOrigin(0.5);

        this.bossHealthBar =
            this.add.graphics();

        this.bossHUD.add([
            background,
            name,
            this.bossHealthBar
        ]);

        this.drawBossHealth();
    }

    // =====================================
    // CREAR PUERTAS
    // =====================================

    makeBossGate(x, closed) {

        const gate = this.add.rectangle(
            x,
            240,
            16,
            480,
            0x514357
        );

        gate
            .setStrokeStyle(3, 0xa48b75)
            .setDepth(7)
            .setVisible(closed);

        this.physics.add.existing(
            gate,
            true
        );

        gate.body.enable = closed;

        this.physics.add.collider(
            this.player,
            gate
        );

        return gate;
    }

    setBossGate(gate, closed) {

        gate.setVisible(closed);

        gate.body.enable = closed;
    }

    // =====================================
    // BARRA DE VIDA DEL JEFE
    // =====================================

    drawBossHealth() {

        this.bossHealthBar.clear();

        for (let i = 0; i < 10; i++) {

            this.bossHealthBar.fillStyle(
                i < this.bossHP
                    ? 0xd44450
                    : 0x49303c,
                1
            );

            this.bossHealthBar.fillRect(
                -150 + i * 30,
                3,
                27,
                11
            );
        }
    }

    // =====================================
    // TRANSICIÓN CINEMATOGRÁFICA AL JEFE
    // =====================================

    startBoss() {

        if (
            this.bossIntroPlaying ||
            this.bossIntroSeen ||
            this.bossActive ||
            this.bossDefeated ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        this.bossIntroPlaying = true;
        this.bossIntroSeen = true;

        // Detener completamente a Juan.
        this.player.setVelocity(0, 0);
        this.player.anims.stop();

        this.player.setTexture('juan-idle');

        // Pausar la física durante la transición.
        this.physics.world.pause();

        // Ocultar mensajes anteriores.
        if (this.messageTimer) {

            this.messageTimer.remove();

            this.messageTimer = null;
        }

        this.tweens.killTweensOf(
            this.messageContainer
        );

        this.messageContainer.setVisible(false);

        this.titleContainer.setVisible(false);

        // Detener la música.
        AudioManager.stopMusic();

        // Limpiar efectos anteriores de cámara.
        this.cameras.main.resetFX();

        // Primera parte: oscurecer.
        this.cameras.main.fadeOut(
            650, 0, 0, 0
        );

        this.time.delayedCall(700, () => {

            if (
                this.isRestarting ||
                this.levelComplete
            ) {
                this.physics.world.resume();
                return;
            }

            // Colocar a Juan correctamente
            // dentro de la cámara del jefe.
            this.player.body.reset(
                5070,
                448
            );

            this.player.setVelocity(0, 0);

            this.player.jumpsUsed = 0;

            // Preparar la arena mientras
            // la pantalla permanece oscura.
            this.activateBossFight();

            // Segunda parte: revelar el escenario.
            this.cameras.main.fadeIn(
                650, 0, 0, 0
            );

            this.time.delayedCall(700, () => {

                if (
                    this.isRestarting ||
                    this.levelComplete
                ) {
                    this.physics.world.resume();
                    return;
                }

                // Terminar la transición.
                this.bossIntroPlaying = false;

                // Recuperar controles y física.
                this.physics.world.resume();

                this.player.setVelocity(0, 0);

                // Dar tiempo para prepararse.
                this.bossNextAttack =
                    this.time.now + 1800;

                this.bossResumeAt =
                    this.time.now + 1000;

                // Reanudar música.
                AudioManager.playMusic(
                    this,
                    'castle_theme'
                );

                AudioManager.playSFX(
                    this,
                    'checkpoint'
                );

                this.showMessage(
                    '¡REY DE LOS SLIMES!\n' +
                    'Salta sobre su cabeza y esquiva sus proyectiles.',
                    1800
                );
            });
        });
    }

    // =====================================
    // ACTIVAR COMBATE
    // =====================================

    activateBossFight() {

        if (
            this.bossActive ||
            this.bossDefeated
        ) {
            return;
        }

        this.bossActive = true;

        // Checkpoint para pérdida de una vida.
        this.checkpointX = 5070;

        this.setBossGate(
            this.bossEntry,
            true
        );

        this.setBossGate(
            this.bossExit,
            true
        );

        this.bossBody.body.enable = true;

        this.bossBody.body.setVelocity(
            0,
            0
        );

        this.bossHUD.setVisible(true);

        this.titleContainer.setVisible(false);

        // Cámara fija para mostrar toda la arena.
        this.cameras.main.stopFollow();

        this.cameras.main.setScroll(
            5000,
            0
        );

        // No iniciar ataques durante la transición.
        this.bossNextAttack = Infinity;

        this.bossResumeAt = Infinity;
    }

    // =====================================
    // FASES DE DIFICULTAD
    // =====================================

   getBossPhase() {

        return {
            speed: 100,
            shotSpeed: 230,
            count: 3,
            interval: 2000
        };
    }
    // =====================================
    // ACTUALIZAR JEFE
    // =====================================

    updateBoss(time) {

        if (
            this.bossIntroPlaying ||
            this.bossDefeated ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        // Esperar la entrada de Juan.
        if (!this.bossActive) {

            if (this.player.x >= 5050) {
                this.startBoss();
            }

            return;
        }

        const boss = this.bossBody;

        const phase = this.getBossPhase();

        // =====================================
        // PATRULLA HORIZONTAL
        // =====================================

        if (boss.x <= 5260) {
            this.bossDirection = 1;
        }

        if (boss.x >= 5820) {
            this.bossDirection = -1;
        }

        const mustStop =
            time < this.bossResumeAt ||
            time < this.bossHurtUntil - 750;

        boss.body.setVelocityX(
            mustStop
                ? 0
                : phase.speed *
                    this.bossDirection
        );

        this.bossVisual.setPosition(
            boss.x,
            482
        );

        // =====================================
        // ANIMACIONES
        // =====================================

        let state =
            Math.floor(time / 180) % 2
                ? 'move'
                : 'idle';

        if (mustStop) {
            state = 'idle';
        }

        if (time < this.bossAttackUntil) {
            state = 'attack';
        }

        if (time < this.bossHurtUntil - 750) {
            state = 'hurt';
        }

        this.bossVisual.setTexture(
            `slime-king-${state}`
        );

        this.bossVisual.setAlpha(
            time < this.bossHurtUntil &&
            Math.floor(time / 90) % 2
                ? 0.5
                : 1
        );

        // =====================================
        // ATAQUES
        // =====================================

        if (
            time >= this.bossNextAttack &&
            time >= this.bossResumeAt &&
            time >= this.bossHurtUntil
        ) {

            this.bossAttackUntil =
                time + 220;

            this.bossNextAttack =
                time + phase.interval;

            this.fireBossShots(
                phase,
                time
            );
        }

        // Eliminar proyectiles fuera de la arena.
        for (
            const shot
            of [...this.bossShots.getChildren()]
        ) {

            if (
                time >= shot.expiresAt ||
                shot.x < 5000 ||
                shot.x > 5960 ||
                shot.y < -30 ||
                shot.y > 550
            ) {

                shot.destroy();
            }
        }
    }

    // =====================================
    // DISPARAR BOLAS DE SLIME
    // =====================================

    fireBossShots(phase, time) {

        if (
            !this.bossActive ||
            this.bossIntroPlaying ||
            this.isRestarting ||
            this.bossDefeated ||
            this.levelComplete
        ) {
            return;
        }

        AudioManager.playSFX(
            this,
            'boss_shoot'
        );
        
        const x =
            this.bossBody.x;

        const y = 443;

        const aim = Math.atan2(
            this.player.body.center.y - y,
            this.player.body.center.x - x
        );

        for (let i = 0; i < phase.count; i++) {

            const angle =
                aim +
                (
                    i -
                    (phase.count - 1) / 2
                ) * 0.20;

            const shot =
                this.bossShots.create(
                    x + Math.cos(angle) * 58,
                    y + Math.sin(angle) * 18,
                    'slime-king-projectile'
                );

            shot
                .setDisplaySize(24, 24)
                .setDepth(9);

            shot.body.setAllowGravity(false);

            const radius =
                shot.width * 10 / 24;

            shot.body.setCircle(
                radius,
                shot.width * 2 / 24,
                shot.height * 2 / 24
            );

            shot.setVelocity(
                Math.cos(angle) *
                    phase.shotSpeed,

                Math.sin(angle) *
                    phase.shotSpeed
            );

            shot.expiresAt =
                time + 4500;
        }
    }

    // =====================================
    // DETECTAR GOLPES CONTRA EL JEFE
    // =====================================

   hitBoss() {

        if (
            !this.bossActive ||
            this.bossIntroPlaying ||
            this.bossDefeated ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        const p = this.player.body;
        const b = this.bossBody.body;

        if (
            !p ||
            !b ||
            !p.enable ||
            !b.enable
        ) {
            return;
        }

        // =====================================
        // DETECCIÓN AMPLIADA DEL GOLPE
        // =====================================

        // Juan debe estar descendiendo.
        const falling =
            p.velocity.y > 0;

        // Detectar contacto en cualquier punto
        // horizontal del cuerpo del slime.
        const horizontalContact =
            p.right > b.left &&
            p.left < b.right;

        // Permitir golpes en toda la mitad
        // superior del cuerpo del jefe.
        const aboveBoss =
            p.center.y < b.center.y;

        // Mayor tolerancia al aterrizar.
        const previousBottom =
            p.prev.y + p.height;

        const validLanding =
            previousBottom <= b.top + 40;

        const stomp =
            falling &&
            horizontalContact &&
            aboveBoss &&
            validLanding;

        // =====================================
        // GOLPE EXITOSO
        // =====================================

        if (stomp) {

            // Rebotar inmediatamente.
            this.player.setVelocityY(-380);

            this.player.jumpsUsed = 1;

            // Evitar que el contacto posterior al golpe
            // también provoque daño a Juan.
            this.bossContactProtectionUntil =
                this.time.now + 350;

            // Evitar que un mismo salto
            // quite múltiples puntos de vida.
            if (
                this.time.now <
                this.bossHurtUntil
            ) {
                return;
            }
            //// MODO DE PRUEBAS: derrotar al jefe de un solo golpe.
//this.bossHP = 0;
            this.bossHP--;

            // Invulnerabilidad temporal del jefe.
            this.bossHurtUntil =
                this.time.now + 1000;

            // Cancelar el ataque que estaba preparando.
            this.bossAttackUntil = 0;

            // Reiniciar el temporizador de ataque.
            const phase = this.getBossPhase();

            this.bossNextAttack =
                this.time.now + phase.interval;

            // Retrasar el siguiente ataque después de recibir daño.
            this.bossNextAttack = this.time.now + 1800;

            // Cancelar la animación de ataque actual.
            this.bossAttackUntil = 0;

            this.drawBossHealth();

            AudioManager.playSFX(
                this,
                'boss_hit'
            );

            this.createBossHitParticles();

            // Comprobar derrota definitiva.
            if (this.bossHP <= 0) {

                this.defeatBoss();
            }

            return;
        }

        // =====================================
        // CONTACTO LATERAL O INFERIOR
        // =====================================

        if (
            !this.isInvulnerable &&
            this.time.now >= this.bossContactProtectionUntil
        ) {

            this.damagePlayer(
                null,
                'boss'
            );
        }
    }

    // =====================================
    // PARTÍCULAS DE DAÑO
    // =====================================

    createBossHitParticles() {

        for (let i = 0; i < 10; i++) {

            const particle = this.add.rectangle(
                this.bossBody.x +
                    Phaser.Math.Between(-35, 35),

                375,

                Phaser.Math.Between(3, 6),

                Phaser.Math.Between(3, 6),

                Phaser.Utils.Array.GetRandom([
                    0xff6b50,
                    0xd63b42,
                    0xffc45d,
                    0xa82239
                ])
            );

            particle.setDepth(15);

            this.tweens.add({
                targets: particle,

                x: particle.x +
                    Phaser.Math.Between(-65, 65),

                y: particle.y -
                    Phaser.Math.Between(15, 60),

                alpha: 0,

                duration: 350,

                ease: 'Quad.easeOut',

                onComplete: () => {
                    particle.destroy();
                }
            });
        }
    }

    // =====================================
    // ELIMINAR PROYECTILES
    // =====================================

    clearBossShots() {

        if (!this.bossShots) {
            return;
        }

        const shots = [
            ...this.bossShots.getChildren()
        ];

        for (const shot of shots) {

            if (shot.body) {
                shot.body.enable = false;
            }

            if (shot.active) {
                shot.destroy();
            }
        }
    }

    // =====================================
    // DERROTA DEFINITIVA DEL JEFE
    // =====================================

    defeatBoss() {

        if (this.bossDefeated) {
            return;
        }

        this.bossActive = false;

        this.bossDefeated = true;

        this.bossHP = 0;

        this.bossBody.body.setVelocity(
            0,
            0
        );

        this.bossBody.body.enable = false;

        this.clearBossShots();

        // Sprite de derrota.
        this.bossVisual
            .setPosition(
                this.bossBody.x,
                482
            )
            .setTexture(
                'slime-king-defeated'
            )
            .setAlpha(1);

        this.drawBossHealth();

        this.bossHUD.setVisible(false);

        // Abrir las puertas.
        this.setBossGate(
            this.bossEntry,
            false
        );

        this.setBossGate(
            this.bossExit,
            false
        );

        // Recuperar la cámara normal.
        this.cameras.main.startFollow(
            this.player,
            true,
            0.08,
            0.08
        );

        this.createBossDefeatParticles();

        AudioManager.playSFX(
            this,
            'boss_defeat'
        );

        this.showMessage(
            '¡EL REY DE LOS SLIMES HA SIDO DERROTADO!\n' +
            'El cofre te espera.',
            3000
        );
    }

    // =====================================
    // PARTÍCULAS DE DERROTA
    // =====================================

    createBossDefeatParticles() {

        const colors = [
            0xff6b50,
            0xd63b42,
            0xa82239,
            0xffd166,
            0xffe5a5
        ];

        for (let i = 0; i < 30; i++) {

            const particle =
                this.add.rectangle(
                    this.bossBody.x +
                        Phaser.Math.Between(-40, 40),

                    440,

                    Phaser.Math.Between(4, 8),

                    Phaser.Math.Between(4, 8),

                    Phaser.Utils.Array.GetRandom(
                        colors
                    )
                );

            particle.setDepth(15);

            this.tweens.add({
                targets: particle,

                x: particle.x +
                    Phaser.Math.Between(-110, 110),

                y: particle.y -
                    Phaser.Math.Between(25, 140),

                alpha: 0,

                scale: 0.3,

                angle: Phaser.Math.Between(
                    -180, 180
                ),

                duration: Phaser.Math.Between(
                    450, 950
                ),

                ease: 'Quad.easeOut',

                onComplete: () => {
                    particle.destroy();
                }
            });
        }

        this.cameras.main.shake(
            180,
            0.003
        );
    }

    // =====================================
    // DETENER TODOS LOS ENEMIGOS
    // =====================================

    freezeCastleEnemies() {

        this.clearBossShots();

        if (this.bossBody?.body) {

            this.bossBody.body.setVelocity(
                0,
                0
            );

            this.bossBody.body.enable = false;
        }

        for (const slime of this.slimes) {

            if (slime.stopMovement) {

                slime.stopMovement();

            } else if (slime.body) {

                slime.body.setVelocity(
                    0,
                    0
                );

                slime.body.setAllowGravity(false);

                slime.anims.stop();
            }
        }
    }

    // =====================================
    // 17. ACTUALIZACIÓN DEL NIVEL
    // =====================================

    update(time, delta) {

        this.updateLavaVisuals(delta);

        // Detener las mecánicas durante
        // la derrota o la victoria.
        if (
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        // Bloquear controles durante
        // toda la transición cinematográfica.
        if (this.bossIntroPlaying) {

            this.player.setVelocity(0, 0);

            return;
        }

        // Movimiento normal.
        this.player.update();

        // Plataformas móviles.
        this.updateMovingPlatforms(delta);

        // Slimes normales.
        for (const slime of this.slimes) {

            slime.update();
        }

        // Checkpoints.
        this.updateCheckpoint();

        // Daño por lava.
        this.checkLava();

        // Caída fuera del escenario.
        if (this.player.y > 620) {

            this.damagePlayer(
                null,
                'fall'
            );
        }

        if (
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        // Actualizar el jefe con el mismo reloj
        // utilizado por todos sus temporizadores.
        this.updateBoss(this.time.now);

        if (
            this.isRestarting ||
            this.levelComplete ||
            this.bossIntroPlaying
        ) {
            return;
        }

        // =====================================
        // CARTEL Y COFRE
        // =====================================

        if (
            Phaser.Input.Keyboard.JustDown(
                this.interactKey
            )
        ) {

            for (const sign of this.signs) {

                if (
                    Math.abs(
                        this.player.x -
                        sign.x
                    ) < 90
                ) {

                    AudioManager.playSFX(
                        this,
                        'sign_interact'
                    );

                    this.showMessage(
                        sign.text
                    );

                    return;
                }
            }

            if (
                Math.abs(
                    this.player.x -
                    this.chestX
                ) < 110
            ) {

                this.interactWithChest();
            }
        }
    }
}