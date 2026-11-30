
import Phaser from 'phaser';
import { Player } from '../entities/Player.js';
import { Slime } from '../entities/Slime.js';
import { CoinManager } from '../systems/CoinManager.js';
import { GameState } from '../systems/GameState.js';
import { GameHUD } from '../ui/GameHUD.js';
import { AudioManager } from '../systems/AudioManager.js';

export class ForestScene extends Phaser.Scene {
    constructor() {
        super('ForestScene');
    }

    create() {
        this.worldWidth = 2800;
        this.worldHeight = 800;

        GameState.startLevel(1);
        AudioManager.playMusic(this, 'forest_theme');

        this.isInvulnerable = false;
        this.isRestarting = false;
        this.levelComplete = false;
        this.checkpointX = 100;

        this.physics.world.setBounds(
            0, 0, this.worldWidth, this.worldHeight
        );

        // Permitir caídas por debajo del escenario.
        this.physics.world.setBoundsCollision(
            true, true, true, false
        );

        this.cameras.main.setBounds(
            0, 0, this.worldWidth, 540
        );

        this.createBackground();
        this.createPlatforms();
        this.createPlayer();
        this.createCoins();
        this.createEnemies();
        this.createSigns();
        this.createExit();

        this.hud = new GameHUD(this);

        this.cameras.main.startFollow(
            this.player, true, 0.08, 0.08
        );

        this.interactKey = this.input.keyboard.addKey(
            Phaser.Input.Keyboard.KeyCodes.E
        );

        this.createMessageBox();

        // Volver a la selección de niveles con ESC.
        this.input.keyboard.on('keydown-ESC', () => {
            if (this.isRestarting || this.levelComplete) {
                return;
            }

            // Conservar las monedas obtenidas
            // antes de abandonar voluntariamente.
            GameState.saveCurrentProgress();

            AudioManager.playSFX(this, 'ui_click');
            AudioManager.stopMusic();

            this.scene.start('LevelSelectScene');
        });
    }

    createBackground() {
        this.cameras.main.setBackgroundColor('#294D3E');

        // Fondo repetible del bosque.
        this.forestBackground = this.add.tileSprite(
            0,
            0,
            960,
            540,
            'forest-background'
        )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(-100);

        // Título del escenario.
        this.add.text(
            100,
            150,
            'BOSQUE DE LOS EXPEDIENTES PERDIDOS',
            {
                fontFamily: 'Arial',
                fontSize: '28px',
                fontStyle: 'bold',
                color: '#f5e6c8',
                stroke: '#294d3e',
                strokeThickness: 5
            }
        );
    }

    createPlatforms() {
        this.platforms = this.physics.add.staticGroup();

        // =====================================
        // FUNCIÓN BASE PARA COLISIONES
        // =====================================

        const platform = (x, y, width, height, color) => {
            const object = this.add.rectangle(
                x, y, width, height, color
            );

            this.physics.add.existing(object, true);
            this.platforms.add(object);

            return object;
        };

        // =====================================
        // TEXTURA DEL TERRENO
        // =====================================

        const ground = (x, y, width, height) => {

            const collision = platform(
                x, y, width, height, 0x477b48
            );

            collision.setVisible(false);

            const texture = this.add.tileSprite(
                x,
                y,
                width,
                height,
                'forest-ground'
            );

            texture.setOrigin(0.5);
            texture.setTileScale(1, height / 64);
            texture.setDepth(0);

            return collision;
        };

        // =====================================
        // PLATAFORMAS DE MADERA ANTIGUA
        // =====================================

        const woodenPlatform = (x, y, width, height) => {

            const collision = platform(
                x, y, width, height, 0x79563e
            );

            collision.setVisible(false);

            const texture = this.add.tileSprite(
                x,
                y,
                width,
                height,
                'forest-platform'
            );

            texture.setOrigin(0.5);
            texture.setTileScale(1, height / 20);
            texture.setDepth(0);

            return collision;
        };

        // =====================================
        // TRONCOS NATURALES
        // =====================================

        const log = (x, y, width, height, flip = false) => {

            // Cuerpo físico invisible.
            const collision = platform(
                x, y, width, height, 0x79563e
            );

            collision.setVisible(false);

            // Sprite del tronco.
            const texture = this.add.image(
                x,
                y,
                'forest-log'
            );

            texture.setOrigin(0.5);
            texture.setDisplaySize(width, height);
            texture.setFlipX(flip);
            texture.setDepth(0);

            return collision;
        };

        // =====================================
        // TERRENO PRINCIPAL
        // =====================================

        // Cuatro tramos de terreno separados
        // por tres precipicios.
        // Los puntos de reaparición se mantienen
        // sobre terreno firme.

        ground(330, 510, 660, 60);
        ground(1225, 510, 650, 60);
        ground(2010, 510, 420, 60);
        ground(2620, 510, 360, 60);

        // =====================================
        // ZONA 1: ASCENSO EN ZIGZAG
        // =====================================

        // El jugador avanza hacia el tronco,
        // sube y regresa hacia la izquierda
        // para alcanzar las plataformas altas.

        log(555, 460, 90, 40);

        woodenPlatform(430, 375, 120, 20);
        woodenPlatform(285, 300, 110, 20);
        woodenPlatform(445, 225, 140, 20);

        // =====================================
        // PRIMER PRECIPICIO
        // =====================================

        // Plataformas estrechas que requieren
        // saltos consecutivos de precisión.

        woodenPlatform(720, 415, 80, 20);
        woodenPlatform(850, 400, 76, 20);

        // =====================================
        // ZONA 2: ESCALERA INVERTIDA
        // =====================================

        // Para alcanzar las monedas superiores
        // el jugador debe avanzar hasta el tronco
        // y después regresar hacia la izquierda.

        log(1470, 460, 90, 40, true);

        woodenPlatform(1330, 375, 120, 20);
        woodenPlatform(1160, 300, 160, 20);
        woodenPlatform(990, 225, 120, 20);

        // =====================================
        // SEGUNDO PRECIPICIO
        // =====================================

        woodenPlatform(1615, 420, 76, 20);
        woodenPlatform(1750, 385, 80, 20);

        // =====================================
        // ZONA 3: OBSTÁCULOS INFERIORES
        // =====================================

        log(2050, 460, 85, 40);

        // =====================================
        // TERCER PRECIPICIO
        // =====================================

        woodenPlatform(2285, 415, 76, 20);
        woodenPlatform(2405, 395, 80, 20);

        // =====================================
        // ZONA 4: ASCENSO FINAL INVERTIDO
        // =====================================

        // El jugador debe avanzar hacia el último
        // tramo del bosque y subir en dirección
        // contraria a la salida.

        log(2590, 460, 85, 40, true);

        woodenPlatform(2490, 375, 110, 20);
        woodenPlatform(2320, 300, 160, 20);
        woodenPlatform(2150, 225, 120, 20);
    }

    createPlayer() {
        this.player = new Player(this, 100, 400);

        this.physics.add.collider(
            this.player,
            this.platforms
        );
    }

    createCoins() {
        this.coinManager = new CoinManager(
            this, this.player
        );

        // El primer cartel aparece antes de todas las monedas.
        // Las monedas están repartidas entre rutas altas y bajas.
        // Algunas requieren retroceder para poder alcanzarlas.

        const positions = [

            // =====================================
            // ZONA 1: ASCENSO EN ZIGZAG
            // =====================================

            [285, 255],
            [445, 180],
            [625, 445],

            // =====================================
            // PRIMER PRECIPICIO
            // =====================================

            [850, 355],

            // =====================================
            // ZONA 2: ESCALERA INVERTIDA
            // =====================================

            [1160, 255],
            [990, 180],

            // =====================================
            // SEGUNDO PRECIPICIO
            // =====================================

            [1750, 340],

            // =====================================
            // ZONA 3: OBSTÁCULOS INFERIORES
            // =====================================

            [2180, 445],

            // =====================================
            // ZONA 4: ASCENSO FINAL INVERTIDO
            // =====================================

            [2320, 255],
            [2150, 180]

        ];

        positions.forEach(([x, y], index) => {
            this.coinManager.createCoin(
                `forest-${index + 1}`,
                x,
                y
            );
        });
    }

    createEnemies() {
        this.slimes = [];

        // Se recibe la coordenada Y para permitir
        // colocar slimes tanto en el suelo
        // como sobre las plataformas elevadas.

        const createSlime = (x, y, left, right) => {
            const slime = new Slime(
                this, x, y, left, right
            );

            this.physics.add.collider(
                slime, this.platforms
            );

            this.physics.add.overlap(
                this.player,
                slime,
                (player, enemy) => {
                    this.handleSlimeContact(player, enemy);
                }
            );

            this.slimes.push(slime);
        };

        // =====================================
        // SLIMES TERRESTRES
        // =====================================

        // Slime 1: primera zona del bosque.
        createSlime(380, 440, 275, 480);

        // Slime 2: segundo tramo del terreno.
        createSlime(1170, 440, 1100, 1280);

        // Slime 3: cerca del tercer precipicio.
        createSlime(2120, 440, 2108, 2180);

        // Slime 4: último tramo del bosque.
        createSlime(2500, 440, 2470, 2520);

        // =====================================
        // SLIMES SOBRE PLATAFORMAS
        // =====================================

        // Slime 5: protege la moneda
        // de la segunda ruta elevada.

        createSlime(1160, 250, 1115, 1205);

        // Slime 6: protege la moneda
        // de la plataforma sobre el precipicio.

        createSlime(2320, 250, 2275, 2365);
    }

    // =====================================
    // DETECTAR CONTACTO CON LOS SLIMES
    // =====================================

    handleSlimeContact(player, enemy) {

        if (
            this.isRestarting ||
            this.levelComplete ||
            enemy.isDefeated ||
            enemy.isStopped ||
            !player.body ||
            !enemy.body ||
            !player.body.enable ||
            !enemy.body.enable
        ) {
            return;
        }

        const playerBody = player.body;
        const enemyBody = enemy.body;

        // Juan debe estar descendiendo.
        const isFalling =
            playerBody.velocity.y > 0;

        // Posición inferior de Juan en el paso
        // físico anterior.
        const previousPlayerBottom =
            playerBody.prev.y + playerBody.height;

        // Posición superior anterior del slime.
        const previousEnemyTop =
            enemyBody.prev.y;

        // Tolerancia pequeña para detectar el impacto.
        const tolerance = 6;

        // Los pies de Juan deben venir desde arriba.
        const wasAbove =
            previousPlayerBottom <=
            previousEnemyTop + tolerance;

        // Comprobar que los pies alcanzaron al slime.
        const reachedEnemy =
            playerBody.bottom >= enemyBody.top;

        // Comprobar que Juan se encuentra sobre el slime.
        const horizontalOverlap =
            Math.min(
                playerBody.right,
                enemyBody.right
            ) -
            Math.max(
                playerBody.left,
                enemyBody.left
            );

        const isAboveEnemy =
            playerBody.center.y < enemyBody.center.y;

        // =====================================
        // IMPACTO DESDE ARRIBA
        // =====================================

        if (
            isFalling &&
            wasAbove &&
            reachedEnemy &&
            horizontalOverlap >= 8 &&
            isAboveEnemy
        ) {

            // Derrotar al slime.
            enemy.defeat();

            // Pequeño rebote automático de Juan.
            player.setVelocityY(-320);

            // Mantener el estado de salto.
            player.jumpsUsed = 1;

            // Mostrar la apariencia de salto.
            player.anims.stop();
            player.setTexture('juan-jump');

            return;
        }

        // =====================================
        // CONTACTO LATERAL O INFERIOR
        // =====================================

        this.damagePlayer(enemy);
    }

    // =====================================
    // DETENER TODOS LOS ENEMIGOS
    // =====================================

    stopAllSlimes() {
        for (const slime of this.slimes) {

            if (slime && !slime.isDefeated) {
                slime.stopMovement();
            }

        }
    }

    createSigns() {
        this.signs = [
            {
                x: 165,
                text: 'Primera pista: el camino comienza donde se pierden los expedientes.'
            },
            {
                x: 1320,
                text: 'Aviso legal: la montaña contiene pruebas que deberás superar.'
            }
        ];

        this.signs.forEach(sign => {
            this.add.image(sign.x, 480, 'sign')
                .setOrigin(0.5, 1)
                .setDisplaySize(72, 104);
        });
    }

    createExit() {
        this.exitX = 2680;

        // Entrada rocosa hacia la montaña.
        this.add.image(
            this.exitX,
            480,
            'forest-exit'
        )
        .setOrigin(0.5, 1)
        .setDepth(1);

        // Texto superior de la salida.
        this.add.text(
            this.exitX,
            365,
            'SALIDA',
            {
                fontFamily: 'Pixelify Sans',
                fontSize: '22px',
                color: '#ffe4a8',
                stroke: '#253329',
                strokeThickness: 4
            }
        )
        .setOrigin(0.5)
        .setDepth(2);
    }

    createMessageBox() {

        this.messageTimer = null;

        // Contenedor fijo en la parte superior.
        this.messageContainer = this.add.container(480, 145)
            .setScrollFactor(0)
            .setDepth(200)
            .setVisible(false);

        // Sombra del cuadro.
        const shadow = this.add.rectangle(
            5, 5, 740, 104, 0x000000, 0.35
        );

        // Marco exterior.
        const outerFrame = this.add.rectangle(
            0, 0, 740, 104, 0x493525
        );

        // Marco dorado.
        const goldFrame = this.add.rectangle(
            0, 0, 732, 96, 0xd6a14d
        );

        // Fondo interior.
        const background = this.add.rectangle(
            0, 0, 724, 88, 0x252438, 0.98
        );

        // Etiqueta superior.
        const titleBackground = this.add.rectangle(
            -270, -52, 150, 28, 0xd6a14d
        );

        this.messageTitle = this.add.text(
            -270, -52, '¡ AVISO !',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '20px',
                color: '#35241c',
                fontStyle: 'bold'
            }
        ).setOrigin(0.5);

        // Texto principal.
        this.message = this.add.text(
            0, 5, '',
            {
                fontFamily: 'Pixelify Sans, monospace',
                fontSize: '22px',
                color: '#f5e6c8',
                align: 'center',
                lineSpacing: 5,
                wordWrap: {
                    width: 680,
                    useAdvancedWrap: true
                }
            }
        ).setOrigin(0.5);

        // Integrar todos los elementos.
        this.messageContainer.add([
            shadow,
            outerFrame,
            goldFrame,
            background,
            titleBackground,
            this.messageTitle,
            this.message
        ]);
    }

    showMessage(text, duration = 3000, title = '¡ AVISO !') {

        // Cancelar el mensaje anterior.
        if (this.messageTimer) {
            this.messageTimer.remove();
            this.messageTimer = null;
        }

        // Cancelar animaciones anteriores.
        this.tweens.killTweensOf(this.messageContainer);

        // Actualizar el contenido.
        this.messageTitle.setText(title);
        this.message.setText(text);

        // Preparar la entrada.
        this.messageContainer
            .setY(135)
            .setAlpha(0)
            .setVisible(true);

        // Animación de aparición.
        this.tweens.add({
            targets: this.messageContainer,
            y: 145,
            alpha: 1,
            duration: 180,
            ease: 'Quad.easeOut'
        });

        // Ocultar después del tiempo establecido.
        this.messageTimer = this.time.delayedCall(
            duration,
            () => {

                this.messageTimer = null;

                this.tweens.add({
                    targets: this.messageContainer,
                    y: 135,
                    alpha: 0,
                    duration: 180,
                    ease: 'Quad.easeIn',

                    onComplete: () => {
                        this.messageContainer.setVisible(false);
                    }
                });
            }
        );
    }

    damagePlayer(enemy = null) {
        if (
            this.isInvulnerable ||
            this.isRestarting ||
            this.levelComplete
        ) {
            return;
        }

        this.isInvulnerable = true;

        const lives = GameState.loseLife();
        this.events.emit('livesChanged');

        // Derrota.
        if (lives <= 0) {
            this.isRestarting = true;

            // Detener los slimes para impedir
            // que abandonen sus zonas de patrullaje.
            this.stopAllSlimes();

            // Si cayó al vacío, mostrarlo en una zona segura.
            if (this.player.y > 540) {
                this.player.setPosition(
                    this.checkpointX, 448
                );

                this.cameras.main.centerOn(
                    this.player.x, this.player.y
                );
            }

            this.player.playDeath();

            AudioManager.playSFX(this, 'game_over');

            this.showMessage(
                'CASO ARCHIVADO\nReintentando el bosque...',
                1500,
                '¡ DERROTA !'
            );

            this.time.delayedCall(1500, () => {
                GameState.restartLevel();
                this.scene.restart();
            });

            return;
        }

        // Daño sin perder todas las vidas.
        this.player.playHurt();

        AudioManager.playSFX(this, 'hurt');

        if (enemy) {
            const direction =
                this.player.x < enemy.x ? -1 : 1;

            this.player.setVelocity(
                direction * 220, -250
            );
        } else {
            this.player.setPosition(
                this.checkpointX, 400
            );

            this.player.setVelocity(0, 0);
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

    completeForest() {
        if (this.levelComplete) return;

        this.levelComplete = true;

        // Detener los enemigos durante la victoria.
        this.stopAllSlimes();

        GameState.completeLevel();

        // Celebración de Juan.
        this.player.playVictory();
        AudioManager.playSFX(this, 'level_complete');

        this.showMessage(
            '¡BOSQUE SUPERADO!\n' +
            'Siguiente destino: Montaña de las Pruebas',
            1800,
            '¡ VICTORIA !'
        );

        this.time.delayedCall(2000, () => {
            this.cameras.main.fadeOut(500, 0, 0, 0);

            this.cameras.main.once(
                Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
                () => {
                    AudioManager.stopMusic();
                    this.scene.start('MountainScene');
                }
            );
        });
    }

    update() {

        // Desplazamiento del fondo con efecto parallax.
        if (this.forestBackground) {
            this.forestBackground.tilePositionX =
                this.cameras.main.scrollX * 0.35;
        }

        if (this.isRestarting || this.levelComplete) {
            return;
        }

        this.player.update();

        // Actualizar únicamente los slimes vivos.
        for (const slime of this.slimes) {

            if (!slime.isDefeated && !slime.isStopped) {
                slime.update();
            }

        }

        // Puntos seguros para reaparecer después de una caída.
        if (this.player.x > 1900) {

            if (this.checkpointX < 1900) {
                AudioManager.playSFX(this, 'checkpoint');
            }

            this.checkpointX = 1900;

        } else if (this.player.x > 1050) {

            if (this.checkpointX < 1050) {
                AudioManager.playSFX(this, 'checkpoint');
            }

            this.checkpointX = 1050;
        }

        // Detectar caídas.
        if (this.player.y > 620) {
            this.damagePlayer();
        }

        // Interactuar con carteles y salida.
        if (Phaser.Input.Keyboard.JustDown(
            this.interactKey
        )) {

            for (const sign of this.signs) {
                if (Math.abs(this.player.x - sign.x) < 90) {

                    AudioManager.playSFX(this, 'sign_interact');

                    this.showMessage(sign.text, 4500, '¡ PISTA !');
                    return;
                }
            }

            if (Math.abs(this.player.x - this.exitX) < 100) {
                this.completeForest();
            }
        }
    }
}
