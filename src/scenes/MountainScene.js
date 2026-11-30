
import Phaser from 'phaser';
import { Player } from '../entities/Player.js';
import { CoinManager } from '../systems/CoinManager.js';
import { GameState } from '../systems/GameState.js';
import { GameHUD } from '../ui/GameHUD.js';
import { AudioManager } from '../systems/AudioManager.js';

export class MountainScene extends Phaser.Scene {
    constructor() {
        super('MountainScene');
    }

    create() {
        this.worldWidth = 960;
        this.worldHeight = 1900;

        GameState.startLevel(2);
        AudioManager.playMusic(this, 'mountain_theme');

        this.isInvulnerable = false;
        this.isRestarting = false;
        this.levelComplete = false;

        this.checkpoint = {
            x: 220,
            y: 1760
        };

        this.fallStartY = null;
        this.messageTimer = null;
        this.temporaryPlatforms = [];

        // =====================================
        // CONFIGURACIÓN DE NUEVAS MECÁNICAS
        // =====================================

        this.icePlatforms = [];

        this.rocks = [];
        this.rockWarning = null;
        this.rockWarningTimer = null;
        this.rockWait = 0;

        this.icePlatforms = [];

        this.rocks = [];
        this.rockWarning = null;
        this.rockWarningTimer = null;
        this.rockWait = 0;

        // Seguimiento del progreso entre plataformas.
        this.lastRockPlatform = null;

        // Configuración de rocas.
        this.rockWaitTime = 1200;
        this.rockWarningTime = 400;
        this.rockRadius = 18;
        this.rockSpeed = 480;

        // Daño por caída.
        this.maxFallDistance = 260;

        // Movimiento sobre hielo.
        this.iceAcceleration = 850;
        this.iceDeceleration = 180;

        // Bloqueo temporal sobre hielo.
        this.iceLockDuration = 450;
        this.iceLockUntil = 0;
        this.iceLockedVelocity = 0;
        this.wasOnIce = false;

        this.physics.world.setBounds(
            0,
            0,
            this.worldWidth,
            this.worldHeight
        );

        this.physics.world.setBoundsCollision(
            true, true, true, false
        );

        this.cameras.main.setBounds(
            0,
            0,
            this.worldWidth,
            this.worldHeight
        );

        this.createBackground();
        this.createPlatforms();
        this.createPlayer();
        this.createCoins();
        this.createSigns();
        this.createExit();
        this.createInterface();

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

        this.cameras.main.setDeadzone(160, 90);

        // Volver a la selección de niveles con ESC.
        this.input.keyboard.on('keydown-ESC', () => {
            if (this.isRestarting || this.levelComplete) {
                return;
            }

            // Eliminar las rocas pendientes.
            this.clearRockHazards();

            // Conservar las monedas obtenidas
            // antes de abandonar voluntariamente.
            GameState.saveCurrentProgress();

            AudioManager.playSFX(this, 'ui_click');
            AudioManager.stopMusic();

            this.scene.start('LevelSelectScene');
        });
    }

    // =====================================
    // FONDO DE LA MONTAÑA
    // =====================================

    createBackground() {
        this.cameras.main.setBackgroundColor('#b9d8eb');

        this.add.image(
            0,
            0,
            'mountain-background'
        )
        .setOrigin(0, 0)
        .setDisplaySize(
            this.worldWidth,
            this.worldHeight
        )
        .setDepth(-5);

        // Título del nivel.
        this.add.text(
            660,
            1745,
            'MONTAÑA DE LAS PRUEBAS',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '30px',
                fontStyle: 'bold',
                color: '#f5e6c8',
                stroke: '#263448',
                strokeThickness: 6,
                align: 'center',
                lineSpacing: 5,
                shadow: {
                    offsetX: 2,
                    offsetY: 3,
                    color: '#17202d',
                    fill: true
                }
            }
        )
        .setOrigin(0.5)
        .setDepth(1);
    }

    // =====================================
    // PLATAFORMAS Y TERRENO
    // =====================================

    createPlatforms() {
        this.platforms = this.physics.add.staticGroup();

        const platform = (
            x,
            y,
            width,
            height,
            color,
            textureKey
        ) => {

            // Cuerpo físico de la plataforma.
            const object = this.add.rectangle(
                x, y, width, height, color
            );

            this.physics.add.existing(object, true);
            this.platforms.add(object);

            // Ocultar el rectángulo provisional.
            object.setVisible(false);

            let visual;

            // =====================================
            // TERRENO DEL BOSQUE
            // =====================================

            if (textureKey === 'forest-ground') {

                visual = this.add.tileSprite(
                    x,
                    y,
                    width,
                    height,
                    textureKey
                );

                visual.setOrigin(0.5);
                visual.setTileScale(1, height / 64);
                visual.setDepth(0);

            // =====================================
            // PLATAFORMAS DE PUNTOS DE CONTROL
            // =====================================

            } else if (textureKey === 'mountain-checkpoint') {

                // Una sola imagen de musgo,
                // flores y hongos.
                visual = this.add.image(
                    x,
                    y + height / 2,
                    textureKey
                );

                visual.setOrigin(0.5, 1);
                visual.setDisplaySize(width, 60);
                visual.setDepth(0);

            // =====================================
            // PLATAFORMAS NORMALES Y TEMPORALES
            // =====================================

            } else {

                const frame = this.textures.getFrame(
                    textureKey
                );

                visual = this.add.tileSprite(
                    x,
                    y,
                    width,
                    height,
                    textureKey
                );

                const scale = height / frame.height;

                visual.setTileScale(scale, scale);
                visual.setDepth(0);
            }

            // Asociar la imagen al cuerpo físico.
            object.visual = visual;

            return object;
        };

        // =====================================
        // SUELO INICIAL
        // =====================================

        // Reutilizar el terreno del bosque.
        platform(
            480,
            1852.5,
            960,
            95,
            0x667e72,
            'forest-ground'
        );

        // =====================================
        // CAMINO PRINCIPAL
        // =====================================

        // Se mantienen las 12 plataformas.
        // Cada plataforma está 130 px más arriba
        // que la anterior.
        //
        // Se conserva completamente la distribución
        // diseñada para la montaña.
        //
        // Los puntos de control mantienen
        // exactamente sus posiciones originales.

        this.steps = [

            // =====================================
            // TRAMO 1: DESPRENDIMIENTO DE ROCAS
            // =====================================

            { x: 220, y: 1730 },
            { x: 480, y: 1600 },
            { x: 300, y: 1470 },

            // Primer punto de control.
            { x: 610, y: 1340 },

            // =====================================
            // TRAMO 2: SUPERFICIES CONGELADAS
            // =====================================

            { x: 810, y: 1210 },
            { x: 510, y: 1080 },
            { x: 180, y: 950 },

            // Segundo punto de control.
            { x: 350, y: 820 },

            // =====================================
            // TRAMO 3: PLATAFORMAS FRÁGILES
            // =====================================

            // Saltos largos y cambios de dirección.
            { x: 620, y: 690 },
            { x: 830, y: 560 },
            { x: 570, y: 430 },

            // Tercer punto de control.
            { x: 350, y: 300 }

        ];

        this.steps.forEach((step, index) => {

            const isRest = [3, 7, 11].includes(index);

            const isTemporary = [8, 9, 10].includes(index);

            const isIce = [4, 5, 6].includes(index);

            const width = isRest ? 240 : 170;

            let color = 0x857465;

            if (isRest) {
                color = 0x526e5c;
            }

            if (isTemporary) {
                color = 0xd49b48;
            }

            if (isIce) {
                color = 0x65bfff;
            }

            // Seleccionar una sola textura
            // para cada tipo de plataforma.
            let textureKey = 'mountain-platform';

            if (isRest) {
                textureKey = 'mountain-checkpoint';
            }

            if (isTemporary) {
                textureKey = 'mountain-platform-fragile';
            }

            if (isIce) {
                textureKey = 'mountain-platform-ice';
            }

            const object = platform(
                step.x,
                step.y,
                width,
                24,
                color,
                textureKey
            );

            // =====================================
            // PLATAFORMAS CONGELADAS
            // =====================================

            if (isIce) {
                this.icePlatforms.push(object);
            }

            // =====================================
            // PLATAFORMAS TEMPORALES
            // =====================================

            if (isTemporary) {
                this.temporaryPlatforms.push({
                    object,
                    active: true,
                    triggered: false,
                    disappearing: false,
                    timer: null,
                    tween: null
                });
            }
        });

        // =====================================
        // PLATAFORMAS OPCIONALES
        // =====================================

        // Las rutas opcionales se distribuyen
        // en diferentes lados de la montaña.
        //
        // El jugador tendrá que decidir por dónde
        // subir, desviarse del camino principal
        // y regresar para conseguir algunas monedas.

        const optionalPlatforms = [

            // =====================================
            // RUTA OPCIONAL INFERIOR
            // =====================================

            { x: 140, y: 1600 },
            { x: 640, y: 1470 },

            // =====================================
            // RUTA OPCIONAL INTERMEDIA
            // =====================================

            { x: 830, y: 1080 },
            { x: 620, y: 950 },

            // =====================================
            // RUTA OPCIONAL SUPERIOR
            // =====================================

            { x: 120, y: 690 },
            { x: 370, y: 560 }

        ];

        optionalPlatforms.forEach(step => {

            const isIce =
                step.y === 1080 ||
                step.y === 950;

            const object = platform(
                step.x,
                step.y,
                150,
                24,
                isIce ? 0x65bfff : 0x739b77,
                isIce
                    ? 'mountain-platform-ice'
                    : 'mountain-platform'
            );

            if (isIce) {
                this.icePlatforms.push(object);
            }
        });

        // =====================================
        // PLATAFORMA DE LLEGADA
        // =====================================

        platform(
            480,
            170,
            260,
            28,
            0x526e5c,
            'mountain-platform'
        );
    }

    // =====================================
    // JUGADOR
    // =====================================

    createPlayer() {
        this.player = new Player(
            this,
            220,
            1760
        );

        // Mantener a Juan delante de los
        // elementos gráficos del escenario.
        this.player.setDepth(5);

        // Doble salto exclusivo de esta escena.
        this.player.setDoubleJump(true);

        this.physics.add.collider(
            this.player,
            this.platforms
        );
    }

    // =====================================
    // MONEDAS
    // =====================================

    createCoins() {
        this.coinManager = new CoinManager(
            this,
            this.player
        );

        // EXACTAMENTE 10 MONEDAS.
        //
        // Se distribuyen entre el camino principal
        // y las rutas opcionales.
        //
        // Algunas monedas se encuentran cerca
        // de los extremos de las plataformas.

        const positions = [

            // =====================================
            // TRAMO 1: RUTAS INFERIORES
            // =====================================

            // Moneda 1: extremo izquierdo.
            [100, 1555],

            // Moneda 2: ruta alternativa derecha.
            [680, 1425],

            // Moneda 3: primer punto de control.
            [565, 1295],

            // =====================================
            // TRAMO 2: RUTAS INTERMEDIAS
            // =====================================

            // Moneda 4: extremo derecho.
            [875, 1035],

            // Moneda 5: plataforma alternativa.
            [665, 905],

            // Moneda 6: segundo punto de control.
            [395, 775],

            // =====================================
            // TRAMO 3: RUTAS SUPERIORES
            // =====================================

            // Moneda 7: extremo izquierdo.
            [80, 645],

            // Moneda 8: plataforma alternativa.
            [415, 515],

            // Moneda 9: plataforma frágil derecha.
            [875, 515],

            // Moneda 10: último punto de control.
            [300, 255]

        ];

        positions.forEach(([x, y], index) => {
            this.coinManager.createCoin(
                `mountain-${index + 1}`,
                x,
                y
            );
        });
    }

    // =====================================
    // LETREROS
    // =====================================

    createSigns() {
        this.signs = [
            {
                x: 340,
                y: 1785,
                messagePosition: 'top',
                text:
                    'Toda buena defensa necesita pruebas.\n' +
                    'Presiona SALTAR otra vez en el aire ' +
                    'para realizar un doble salto.\n' +
                    '¡No te detengas! Pueden caer rocas.'
            },
            {
                x: 350,
                y: 765,
                messagePosition: 'bottom',
                text:
                    '¡Cuidado! Las plataformas agrietadas ' +
                    'desaparecen después de pisarlas.\n' +
                    'Sigue ascendiendo hacia el castillo.'
            }
        ];

        this.signs.forEach(sign => {
            this.add.image(
                sign.x,
                sign.y + (sign.x === 340 ? 20 : 32.5),
                'sign'
            )
            .setOrigin(0.5, 1)
            .setDisplaySize(72, 104);
        });
    }

    // =====================================
    // ENTRADA AL CASTILLO
    // =====================================

    createExit() {
        this.exitX = 480;
        this.exitY = 95;

        this.add.image(
            this.exitX,
            156,
            'mountain-exit'
        )
        .setOrigin(0.5, 1)
        .setDisplaySize(168, 140)
        .setDepth(0);
    }

    // =====================================
    // INTERFAZ Y MENSAJES
    // =====================================

    createInterface() {

        // Las instrucciones de movimiento
        // se muestran desde GameHUD.

        // Contenedor fijo para los avisos.
        this.messageContainer = this.add.container(
            480,
            450
        )
        .setScrollFactor(0)
        .setDepth(200)
        .setVisible(false);

        // Fondo y marco del aviso.
        this.messageBackground = this.add.graphics();

        // Encabezado.
        this.messageTitle = this.add.text(
            0,
            0,
            'AVISO',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '20px',
                fontStyle: 'bold',
                color: '#ffd166'
            }
        ).setOrigin(0.5);

        // Contenido del aviso.
        this.message = this.add.text(
            0,
            0,
            '',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '20px',
                color: '#f5e6c8',
                align: 'center',
                lineSpacing: 5,
                wordWrap: { width: 700 }
            }
        ).setOrigin(0.5);

        this.messageContainer.add([
            this.messageBackground,
            this.messageTitle,
            this.message
        ]);
    }

    // =====================================
    // MOSTRAR AVISOS
    // =====================================

    showMessage(
        text,
        duration = 3000,
        position = 'bottom'
    ) {
        if (this.messageTimer) {
            this.messageTimer.remove();
        }

        this.message.setText(text);

        // Ajustar el tamaño del panel al contenido.
        const width = Math.max(
            320,
            this.message.width + 64
        );

        const height = this.message.height + 76;

        const left = -width / 2;
        const top = -height / 2;

        this.messageBackground.clear();

        // Sombra del panel.
        this.messageBackground.fillStyle(
            0x10151d,
            0.65
        );

        this.messageBackground.fillRect(
            left + 5,
            top + 5,
            width,
            height
        );

        // Fondo exterior.
        this.messageBackground.fillStyle(
            0x15243a,
            0.98
        );

        this.messageBackground.fillRect(
            left,
            top,
            width,
            height
        );

        // Marco exterior dorado.
        this.messageBackground.lineStyle(
            3,
            0xd6a14d,
            1
        );

        this.messageBackground.strokeRect(
            left,
            top,
            width,
            height
        );

        // Marco interior.
        this.messageBackground.lineStyle(
            1,
            0x8b704b,
            0.8
        );

        this.messageBackground.strokeRect(
            left + 6,
            top + 6,
            width - 12,
            height - 12
        );

        // Separador del encabezado.
        this.messageBackground.fillStyle(
            0xd6a14d,
            0.6
        );

        this.messageBackground.fillRect(
            left + 24,
            top + 40,
            width - 48,
            2
        );

        // Posición del encabezado.
        this.messageTitle.setPosition(
            0,
            top + 23
        );

        // Posición del contenido.
        this.message.setPosition(
            0,
            top + 54 + this.message.height / 2
        );

        // El primer cartel aparece arriba.
        // Los demás mensajes aparecen abajo.
        if (position === 'top') {

            this.messageContainer.setPosition(
                480,
                82 + height / 2
            );

        } else {

            this.messageContainer.setPosition(
                480,
                520 - height / 2
            );
        }

        this.messageContainer.setVisible(true);

        this.messageTimer = this.time.delayedCall(
            duration,
            () => {
                this.messageContainer.setVisible(false);
                this.messageTimer = null;
            }
        );
    }

    // =====================================
    // DESPRENDIMIENTO DE ROCAS
    // =====================================

    
updateRockHazards(delta) {

    const body = this.player.body;

    if (
        this.checkpoint.y <= 1280 ||
        this.isRestarting ||
        this.levelComplete
    ) {
        this.clearRockHazards();
        return;
    }

    if (!body || !body.enable) {
        return;
    }

    // Eliminar rocas fuera del escenario.
    for (let i = this.rocks.length - 1; i >= 0; i--) {

        const rock = this.rocks[i];

        if (
            !rock.active ||
            rock.y > this.worldHeight + 80
        ) {
            this.removeRock(rock);
        }
    }

    if (this.isInvulnerable) {
        this.rockWait = 0;
        this.lastRockPlatform = null;
        return;
    }

    const grounded =
        body.blocked.down ||
        body.touching.down;

    // Detectar sobre qué plataforma está Juan.
    if (grounded && body.velocity.y >= 0) {

        const currentPlatform =
            this.platforms.getChildren().find(platform => {

                if (!platform.body || !platform.body.enable) {
                    return false;
                }

                const closeY = Math.abs(
                    body.bottom - platform.body.top
                ) < 8;

                const overlapX =
                    body.right > platform.body.left &&
                    body.left < platform.body.right;

                return closeY && overlapX;
            });

        // Reiniciar el contador únicamente
        // cuando llega a una plataforma diferente.
        if (
            currentPlatform &&
            currentPlatform !== this.lastRockPlatform
        ) {
            this.lastRockPlatform = currentPlatform;
            this.rockWait = 0;
        }
    }

    // No reiniciar el contador al saltar.
    // Saltar sobre la misma plataforma
    // también provocará desprendimientos.

    if (this.rockWarningTimer) {
        return;
    }

    this.rockWait += delta;

    if (this.rockWait >= this.rockWaitTime) {

        this.rockWait = 0;

        this.warnRockFall();
    }
}


    // =====================================
    // ADVERTENCIA DE CAÍDA DE ROCA
    // =====================================

    warnRockFall() {

        // Guardar la posición actual del jugador.
        // La roca no seguirá sus movimientos.
        const targetX = Phaser.Math.Clamp(
            this.player.x,
            25,
            this.worldWidth - 25
        );

        const spawnY = Math.max(
            20,
            this.player.y - 250
        );

        // Crear una advertencia visual.
        const warning = this.add.container(
            targetX,
            this.player.y - 75
        );

        warning.setDepth(20);

        // Fondo circular rojo.
        const background = this.add.circle(
            0,
            0,
            16,
            0x8b2424,
            0.95
        );

        background.setStrokeStyle(
            2,
            0xffd166
        );

        // Signo de advertencia.
        const symbol = this.add.text(
            0,
            0,
            '!',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '26px',
                fontStyle: 'bold',
                color: '#ffffff'
            }
        ).setOrigin(0.5);

        warning.add([
            background,
            symbol
        ]);

        this.rockWarning = warning;

        // Parpadeo de advertencia.
        this.tweens.add({
            targets: warning,
            alpha: 0.3,
            duration: 100,
            yoyo: true,
            repeat: 2
        });

        // =====================================
        // PARTÍCULAS DE ADVERTENCIA
        // =====================================

        for (let i = 0; i < 6; i++) {

            const particle = this.add.rectangle(
                targetX + Phaser.Math.Between(-20, 20),
                spawnY,
                5,
                5,
                0x929292
            );

            particle.setDepth(12);

            this.tweens.add({
                targets: particle,

                y: particle.y + 70,

                x: particle.x +
                    Phaser.Math.Between(-15, 15),

                alpha: 0,

                duration: 500,

                onComplete: () => {
                    particle.destroy();
                }
            });
        }

        // =====================================
        // LANZAR LA ROCA
        // =====================================

        this.rockWarningTimer = this.time.delayedCall(
            this.rockWarningTime,
            () => {

                this.rockWarningTimer = null;

                this.tweens.killTweensOf(warning);

                warning.destroy();

                this.rockWarning = null;

                if (
                    this.checkpoint.y <= 1280 ||
                    this.isRestarting ||
                    this.levelComplete ||
                    this.isInvulnerable
                ) {
                    return;
                }

                this.spawnFallingRock(
                    targetX,
                    spawnY
                );
            }
        );
    }

 
// =====================================
// CREAR ROCA QUE CAE
// =====================================

    spawnFallingRock(x, y) {

        // Crear la roca utilizando su textura.
        const rock = this.physics.add.image(
            x,
            y,
            'mountain-rock'
        );

        // Mantener el tamaño de la roca original.
        const diameter = this.rockRadius * 2;

        rock.setDisplaySize(
            diameter,
            diameter
        );

        rock.setDepth(8);

        // Mantener la colisión circular,
        // considerando la escala de la imagen.
        const radius =
            rock.width / 2;

        rock.body.setCircle(
            radius,
            0,
            (rock.height - radius * 2) / 2
        );

        // Mantener la velocidad de caída original.
        rock.body.setAllowGravity(false);

        rock.body.setVelocity(
            0,
            this.rockSpeed
        );

        rock.body.setCollideWorldBounds(false);

        this.rocks.push(rock);

        // Detectar el impacto contra Juan.
        rock.overlapCollider = this.physics.add.overlap(
            this.player,
            rock,
            (player, fallingRock) => {

                if (
                    !fallingRock.active ||
                    this.isInvulnerable ||
                    this.isRestarting ||
                    this.levelComplete ||
                    this.checkpoint.y <= 1280
                ) {
                    return;
                }

                // Eliminar la roca después del impacto.
                this.removeRock(fallingRock);

                // Perder una vida.
                this.damagePlayer();
            }
        );
    }


    // =====================================
    // ELIMINAR UNA ROCA
    // =====================================

    removeRock(rock) {

        if (!rock) {
            return;
        }

        const index = this.rocks.indexOf(rock);

        if (index !== -1) {
            this.rocks.splice(index, 1);
        }

        // Eliminar también su detector de colisión.
        if (rock.overlapCollider) {

            rock.overlapCollider.destroy();

            rock.overlapCollider = null;
        }

        if (rock.active) {
            rock.destroy();
        }
    }

    // =====================================
    // ELIMINAR TODAS LAS ROCAS
    // =====================================

    clearRockHazards() {

        this.rockWait = 0;

        // Cancelar cualquier roca pendiente.
        if (this.rockWarningTimer) {

            this.rockWarningTimer.remove(false);

            this.rockWarningTimer = null;
        }

        // Eliminar advertencias visibles.
        if (this.rockWarning) {

            this.tweens.killTweensOf(
                this.rockWarning
            );

            this.rockWarning.destroy();

            this.rockWarning = null;
        }

        // Eliminar todas las rocas activas.
        for (const rock of [...this.rocks]) {

            this.removeRock(rock);
        }

        this.rocks = [];
    }

    // =====================================
    // DETECTAR SUPERFICIE CONGELADA
    // =====================================

    isOnIce() {

        const body = this.player.body;

        if (!body || !body.enable) {
            return false;
        }

        const grounded =
            body.blocked.down ||
            body.touching.down;

        if (!grounded) {
            return false;
        }

        for (const platform of this.icePlatforms) {

            if (
                !platform.body ||
                !platform.body.enable
            ) {
                continue;
            }

            // Comprobar que los pies de Juan
            // se encuentran sobre la plataforma.
            const closeY = Math.abs(
                body.bottom - platform.body.top
            ) < 6;

            const overlapX =
                body.right > platform.body.left &&
                body.left < platform.body.right;

            if (closeY && overlapX) {
                return true;
            }
        }

        return false;
    }

    // =====================================
    // MOVIMIENTO SOBRE HIELO
    // =====================================

   
    updateMountainPlayer(delta) {

        const body = this.player.body;

        if (
            !body ||
            !body.enable ||
            this.player.isDead ||
            this.player.isVictorious
        ) {
            return;
        }

        const previousVelocityX = body.velocity.x;

        const onIce = this.isOnIce();

        // =====================================
        // DETECTAR ATERRIZAJE SOBRE HIELO
        // =====================================

        if (onIce && !this.wasOnIce) {

            // Bloquear temporalmente los controles.
            this.iceLockUntil =
                this.time.now + this.iceLockDuration;

            // Conservar la dirección del aterrizaje.
            let direction = Math.sign(previousVelocityX);

            // Si aterriza sin movimiento horizontal,
            // utilizar la dirección hacia la que mira.
            if (direction === 0) {
                direction = this.player.flipX ? -1 : 1;
            }

            // Velocidad del deslizamiento forzado.
            this.iceLockedVelocity =
                direction * Math.max(
                    Math.abs(previousVelocityX),
                    160
                );
        }

        this.wasOnIce = onIce;

        // =====================================
        // PÉRDIDA TEMPORAL DEL CONTROL
        // =====================================

        if (this.time.now < this.iceLockUntil) {

            // Juan no puede cambiar de dirección,
            // frenar ni saltar durante este periodo.
            this.player.setVelocityX(
                this.iceLockedVelocity
            );

            this.player.setFlipX(
                this.iceLockedVelocity < 0
            );

            const grounded =
                body.blocked.down ||
                body.touching.down;

            if (grounded) {
                this.player.jumpsUsed = 0;
            }

            // Consumir pulsaciones de salto para
            // evitar saltos pendientes al desbloquear.
            Phaser.Input.Keyboard.JustDown(
                this.player.cursors.space
            );

            Phaser.Input.Keyboard.JustDown(
                this.player.cursors.up
            );

            Phaser.Input.Keyboard.JustDown(
                this.player.keys.jump
            );

            this.player.updateAnimation(grounded);

            return;
        }

        // =====================================
        // MOVIMIENTO NORMAL
        // =====================================

        this.player.update();

        if (!onIce) {
            return;
        }

        // =====================================
        // MOVIMIENTO RESBALADIZO
        // =====================================

        const left =
            this.player.cursors.left.isDown ||
            this.player.keys.left.isDown;

        const right =
            this.player.cursors.right.isDown ||
            this.player.keys.right.isDown;

        let targetVelocity = 0;

        if (left && !right) {

            targetVelocity = -this.player.speed;

        } else if (right && !left) {

            targetVelocity = this.player.speed;
        }

        const seconds = Math.min(delta, 50) / 1000;

        const acceleration =
            targetVelocity === 0
                ? this.iceDeceleration
                : this.iceAcceleration;

        const difference =
            targetVelocity - previousVelocityX;

        const maxChange =
            acceleration * seconds;

        let newVelocity =
            previousVelocityX +
            Phaser.Math.Clamp(
                difference,
                -maxChange,
                maxChange
            );

        if (
            targetVelocity === 0 &&
            Math.abs(newVelocity) < 5
        ) {
            newVelocity = 0;
        }

        this.player.setVelocityX(newVelocity);

        if (Math.abs(newVelocity) > 5) {

            this.player.setFlipX(
                newVelocity < 0
            );
        }

        const grounded =
            body.blocked.down ||
            body.touching.down;

        this.player.updateAnimation(grounded);
    }


    // =====================================
    // DETECCIÓN DE PLATAFORMAS TEMPORALES
    // =====================================

    // Detectar cuándo Juan aterriza
    // sobre una plataforma temporal.

    updateTemporaryPlatforms() {
        if (!this.player.body.blocked.down) {
            return;
        }

        const playerBottom = this.player.body.bottom;

        for (const temp of this.temporaryPlatforms) {

            if (!temp.active || temp.triggered) {
                continue;
            }

            const object = temp.object;

            const platformTop =
                object.y - object.height / 2;

            const closeY =
                Math.abs(playerBottom - platformTop) < 8;

            const closeX =
                Math.abs(this.player.x - object.x) <
                object.width / 2 + 10;

            if (closeX && closeY) {
                this.activateTemporaryPlatform(temp);
            }
        }
    }

    // =====================================
    // ACTIVACIÓN DE PLATAFORMAS TEMPORALES
    // =====================================

    activateTemporaryPlatform(temp) {
        if (temp.triggered) {
            return;
        }

        temp.triggered = true;

        // Parpadea durante dos segundos.
        // La animación se aplica a la imagen.

        temp.tween = this.tweens.add({
            targets: temp.object.visual,
            alpha: 0.25,
            duration: 160,
            yoyo: true,
            repeat: -1
        });

        temp.timer = this.time.delayedCall(
            2000,
            () => {

                if (temp.tween) {
                    temp.tween.stop();
                    temp.tween = null;
                }

                temp.active = false;
                temp.disappearing = true;

                // Ocultar la textura y desactivar
                // el cuerpo físico.
                temp.object.visual.setVisible(false);
                temp.object.body.enable = false;

                AudioManager.playSFX(
                    this,
                    'platform_break'
                );

                // Reaparece después de tres segundos.
                temp.timer = this.time.delayedCall(
                    3000,
                    () => {

                        // Restaurar colisión y textura.
                        temp.object.body.enable = true;
                        temp.object.visual.setVisible(true);
                        temp.object.visual.setAlpha(1);

                        temp.active = true;
                        temp.triggered = false;
                        temp.disappearing = false;
                        temp.timer = null;
                    }
                );
            }
        );
    }

    // =====================================
    // PUNTOS DE CONTROL
    // =====================================

    updateCheckpoint() {
        if (!this.player.body.blocked.down) {
            return;
        }

        const checkpoints = [
            {
                x: 610,
                platformY: 1340,
                spawnY: 1280
            },
            {
                x: 350,
                platformY: 820,
                spawnY: 760
            },
            {
                x: 350,
                platformY: 300,
                spawnY: 240
            }
        ];

        for (const point of checkpoints) {

            const closeX =
                Math.abs(this.player.x - point.x) < 95;

            const closeY =
                Math.abs(
                    this.player.body.bottom -
                    (point.platformY - 12)
                ) < 10;

            if (
                closeX &&
                closeY &&
                point.spawnY < this.checkpoint.y
            ) {

                this.checkpoint = {
                    x: point.x,
                    y: point.spawnY
                };

                AudioManager.playSFX(
                    this,
                    'checkpoint'
                );

                // =====================================
                // PRIMER CHECKPOINT
                // =====================================

                if (point.spawnY === 1280) {

                    // Terminar definitivamente
                    // el desprendimiento de rocas.
                    this.clearRockHazards();

                    this.showMessage(
                        '¡Punto de control alcanzado!\n' +
                        'Cuidado con las plataformas azules. ' +
                        '¡Son resbaladizas!',
                        3000
                    );

                // =====================================
                // SEGUNDO CHECKPOINT
                // =====================================

                } else if (point.spawnY === 760) {

                    this.showMessage(
                        '¡Punto de control alcanzado!\n' +
                        'Las plataformas agrietadas ' +
                        'desaparecen. ¡No te detengas!',
                        3000
                    );

                // =====================================
                // TERCER CHECKPOINT
                // =====================================

                } else {

                    this.showMessage(
                        '¡Punto de control alcanzado!',
                        1300
                    );
                }
            }
        }
    }

    // =====================================
    // DAÑO POR CAÍDA
    // =====================================

    updateFallDamage() {

        const body = this.player.body;

        if (!body || !body.enable) {
            return false;
        }

        // No acumular daño durante la
        // invulnerabilidad posterior al respawn.
        if (this.isInvulnerable) {

            this.fallStartY = null;

            return false;
        }

        const grounded =
            body.blocked.down ||
            body.touching.down;

        // Medir la altura utilizando los pies
        // del cuerpo físico de Juan.
        const currentY = body.bottom;

        // Registrar el punto más alto alcanzado
        // durante el salto o la caída.
        if (!grounded) {

            if (
                this.fallStartY === null ||
                currentY < this.fallStartY
            ) {
                this.fallStartY = currentY;
            }
        }

        // Comprobar la distancia de caída,
        // incluso en el fotograma del aterrizaje.
        if (this.fallStartY !== null) {

            const distance =
                currentY - this.fallStartY;

            // Dos plataformas equivalen a 260 px.
            // La pequeña tolerancia de 2 px evita
            // errores de redondeo en la física.
            if (
                distance >=
                this.maxFallDistance - 2
            ) {

                this.fallStartY = null;

                this.damagePlayer();

                return true;
            }
        }

        // Reiniciar medición al aterrizar.
        if (grounded) {

            this.fallStartY = null;
        }

        // Protección adicional al caer por
        // debajo de la zona de juego.
        if (this.player.y > 1880) {

            this.damagePlayer();

            return true;
        }

        return false;
    }

    // =====================================
    // PÉRDIDA DE VIDAS Y REAPARICIÓN
    // =====================================

    damagePlayer() {

        if (
            this.isInvulnerable ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        this.isInvulnerable = true;
        this.fallStartY = null;

        // Reiniciar el seguimiento de plataformas.
        this.lastRockPlatform = null;
        this.rockWait = 0;

        // Recuperar los controles al reaparecer.
        this.iceLockUntil = 0;
        this.iceLockedVelocity = 0;
        this.wasOnIce = false;

        // Eliminar las rocas existentes
        // y cancelar las advertencias pendientes.
        this.clearRockHazards();

        const lives = GameState.loseLife();

        this.events.emit('livesChanged');

        // =====================================
        // DERROTA COMPLETA
        // =====================================

        if (lives <= 0) {

            this.isRestarting = true;

            // Colocar a Juan sobre la plataforma segura.
            const deathY =
                this.checkpoint.y === 1760
                    ? 1773
                    : this.checkpoint.y + 16;

            this.player.body.reset(
                this.checkpoint.x,
                deathY
            );

            this.cameras.main.centerOn(
                this.player.x,
                this.player.y
            );

            this.player.playDeath();

            AudioManager.playSFX(
                this,
                'game_over'
            );

            this.showMessage(
                'CASO ARCHIVADO\nReintentando la montaña...',
                1500
            );

            this.time.delayedCall(
                1500,
                () => {

                    GameState.restartLevel();

                    this.scene.restart();
                }
            );

            return;
        }

        // =====================================
        // REAPARICIÓN EN EL CHECKPOINT
        // =====================================

        // Regresar a la última plataforma segura.
        // Reiniciar también el cuerpo físico para
        // evitar conservar posiciones anteriores.
        this.player.body.reset(
            this.checkpoint.x,
            this.checkpoint.y
        );

        this.player.setVelocity(0, 0);

        this.player.jumpsUsed = 0;
        this.player.wasGrounded = false;

        // Reiniciar la medición de caída.
        this.fallStartY = null;

        // Mostrar postura de daño.
        this.player.playHurt();

        AudioManager.playSFX(
            this,
            'hurt'
        );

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

                this.fallStartY = null;
            }
        });
    }

    // =====================================
    // NIVEL COMPLETADO
    // =====================================

    completeMountain() {

        if (this.levelComplete) {
            return;
        }

        this.levelComplete = true;

        // Eliminar las rocas restantes.
        this.clearRockHazards();

        GameState.completeLevel();

        // Celebración de Juan.
        this.player.playVictory();

        AudioManager.playSFX(
            this,
            'level_complete'
        );

        this.showMessage(
            '¡MONTAÑA SUPERADA!\n' +
            'Las pruebas están completas.\n' +
            'Siguiente destino: Castillo del Último Veredicto',
            2000
        );

        this.time.delayedCall(
            2000,
            () => {

                this.cameras.main.fadeOut(
                    500,
                    0,
                    0,
                    0
                );

                this.cameras.main.once(
                    Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
                    () => {

                        AudioManager.stopMusic();

                        this.scene.start('CastleScene');
                    }
                );
            }
        );
    }

    // =====================================
    // ACTUALIZACIÓN DEL NIVEL
    // =====================================

    update(time, delta) {

        if (this.isRestarting || this.levelComplete) {
            return;
        }

        // Comprobar el daño por caída antes
        // de procesar un nuevo salto.
        const receivedFallDamage =
            this.updateFallDamage();

        // Evitar procesar controles durante
        // el mismo fotograma de la reaparición.
        if (
            receivedFallDamage ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        // Actualizar el jugador incluyendo
        // el movimiento sobre hielo.
        this.updateMountainPlayer(delta);

        // Actualizar plataformas frágiles.
        this.updateTemporaryPlatforms();

        // Comprobar los puntos de control.
        this.updateCheckpoint();

        // Actualizar el desprendimiento de rocas.
        this.updateRockHazards(delta);

        if (
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        // =====================================
        // INTERACCIÓN CON CARTELES Y SALIDA
        // =====================================

        if (Phaser.Input.Keyboard.JustDown(
            this.interactKey
        )) {

            for (const sign of this.signs) {

                const closeX =
                    Math.abs(this.player.x - sign.x) < 90;

                const closeY =
                    Math.abs(this.player.y - sign.y) < 100;

                if (closeX && closeY) {

                    AudioManager.playSFX(
                        this,
                        'sign_interact'
                    );

                    this.showMessage(
                        sign.text,
                        3000,
                        sign.messagePosition
                    );

                    return;
                }
            }

            const nearExitX =
                Math.abs(
                    this.player.x - this.exitX
                ) < 100;

            const nearExitY =
                Math.abs(
                    this.player.y - this.exitY
                ) < 110;

            if (nearExitX && nearExitY) {

                this.completeMountain();
            }
        }
    }
}
