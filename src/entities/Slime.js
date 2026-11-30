
import Phaser from 'phaser';

export class Slime extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, leftLimit, rightLimit) {
        super(scene, x, y, 'slime-01');

        scene.add.existing(this);
        scene.physics.add.existing(this);

        // Configuración original de patrulla.
        this.leftLimit = leftLimit;
        this.rightLimit = rightLimit;
        this.speed = 75;
        this.direction = 1;

        // Estados del enemigo.
        this.isDefeated = false;
        this.isStopped = false;

        // Conservar las dimensiones físicas originales.
        this.setSize(40, 40);
        this.setOffset(0, 0);

        this.setCollideWorldBounds(true);
        this.setVelocityX(this.speed);

        // Iniciar animación del enemigo.
        this.play('slime-walk');
    }

    update() {
        if (
            !this.body ||
            !this.body.enable ||
            this.isDefeated ||
            this.isStopped
        ) {
            return;
        }

        const hitRight =
            this.body.blocked.right ||
            this.body.touching.right;

        const hitLeft =
            this.body.blocked.left ||
            this.body.touching.left;

        // Cambiar dirección al llegar al límite derecho.
        if (
            this.direction === 1 &&
            (this.x >= this.rightLimit || hitRight)
        ) {
            this.direction = -1;

        // Cambiar dirección al llegar al límite izquierdo.
        } else if (
            this.direction === -1 &&
            (this.x <= this.leftLimit || hitLeft)
        ) {
            this.direction = 1;
        }

        // Movimiento original.
        this.setVelocityX(
            this.speed * this.direction
        );

        // Orientación del enemigo.
        this.setFlipX(this.direction < 0);

        // Mantener activa la animación.
        this.play('slime-walk', true);
    }

    // =====================================
    // DETENER AL ENEMIGO
    // =====================================

    stopMovement() {
        if (
            !this.body ||
            this.isDefeated ||
            this.isStopped
        ) {
            return;
        }

        this.isStopped = true;

        // Detener completamente el cuerpo físico.
        this.setVelocity(0, 0);
        this.body.setAllowGravity(false);
        this.body.enable = false;

        // Detener la animación de patrulla.
        this.anims.stop();
    }

    // =====================================
    // DERROTA DEL SLIME
    // =====================================

    defeat() {
        if (
            !this.body ||
            this.isDefeated ||
            this.isStopped
        ) {
            return;
        }

        this.isDefeated = true;

        // Guardar la posición inferior del sprite.
        const feetY =
            this.y + this.displayHeight / 2;

        // Desactivar movimiento y colisiones.
        this.setVelocity(0, 0);
        this.body.setAllowGravity(false);
        this.body.enable = false;

        // Detener la animación.
        this.anims.stop();

        const originalScaleX = this.scaleX;
        const originalScaleY = this.scaleY;
        const originalHeight = this.displayHeight;

        // Animación de aplastamiento.
        this.scene.tweens.add({
            targets: this,

            scaleX: originalScaleX * 1.25,
            scaleY: originalScaleY * 0.20,

            y: feetY - originalHeight * 0.10,

            duration: 110,
            ease: 'Quad.easeOut',

            onComplete: () => {

                this.createDefeatParticles();

                // Desaparición del slime.
                this.scene.tweens.add({
                    targets: this,
                    alpha: 0,
                    duration: 180,

                    onComplete: () => {
                        this.setVisible(false);
                        this.setActive(false);
                    }
                });
            }
        });
    }

    // =====================================
    // PARTÍCULAS DE DERROTA
    // =====================================

    createDefeatParticles() {
        const colors = [
            0x70438f,
            0x9560bc,
            0xb982dc,
            0xd6b4ef
        ];

        for (let i = 0; i < 10; i++) {

            const size = Phaser.Math.Between(3, 6);

            const particle = this.scene.add.rectangle(
                this.x,
                this.y,
                size,
                size,
                Phaser.Utils.Array.GetRandom(colors)
            );

            particle.setDepth(10);

            this.scene.tweens.add({
                targets: particle,

                x: particle.x +
                    Phaser.Math.Between(-45, 45),

                y: particle.y -
                    Phaser.Math.Between(15, 45),

                alpha: 0,
                scaleX: 0.2,
                scaleY: 0.2,

                duration: Phaser.Math.Between(220, 380),
                ease: 'Quad.easeOut',

                onComplete: () => {
                    particle.destroy();
                }
            });
        }
    }
}
