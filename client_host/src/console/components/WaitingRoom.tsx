import type { JSX, RefObject } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { publicUrl } from '../../config';

interface WaitingRoomProps {
    titleRef: RefObject<HTMLHeadingElement | null>;
    roomCode: string;
    connectedCount: number;
}

export default function WaitingRoom({
    titleRef,
    roomCode,
    connectedCount,
}: WaitingRoomProps): JSX.Element {
    const controllerUrl = `${publicUrl}/controller?roomCode=${encodeURIComponent(roomCode)}`;

    return (
        <section className="waiting-room">
            <div className="waiting-content">
                <div className="hero-tag">
                    <span /> SALON CRÉÉ
                </div>

                <h1 ref={titleRef} tabIndex={-1}>
                    Prêts à <span>jouer ?</span>
                </h1>

                <p>Scannez le QR code avec votre téléphone pour rejoindre le salon.</p>

                <div className="qr-container">
                    <QRCodeSVG
                        value={controllerUrl}
                        size={220}
                        level="H"
                        bgColor="#ffffff"
                        fgColor="#080b09"
                        title="QR code pour rejoindre le salon"
                    />
                </div>

                <div className="room-code-display">
                    <span className="small-label">CODE DU SALON</span>
                    <strong>{roomCode}</strong>
                </div>

                <div className="waiting-indicator">
                    <span className="waiting-animation" aria-hidden="true" />
                    EN ATTENTE DE JOUEURS
                </div>
            </div>

            <div className="waiting-side">
                <div className="waiting-icon" aria-hidden="true">
                    🎮
                </div>
                <h2>Vos téléphones sont les manettes.</h2>
                <p>
                    Ouvrez l'appareil photo de votre téléphone, scannez le QR code et rejoignez le
                    salon.
                </p>

                <div className="player-count">
                    <strong>{connectedCount}</strong>
                    <span>JOUEUR CONNECTÉ</span>
                </div>
            </div>
        </section>
    );
}
