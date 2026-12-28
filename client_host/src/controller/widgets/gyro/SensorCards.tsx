import type { JSX } from 'react';
import type { SensorValues } from 'sdk';
import type { SensorData } from './gyro.types';
import { formatValue } from './sensors';

const cards: { key: keyof SensorData; icon: string; title: string; unit: string }[] = [
    {
        key: 'acceleration',
        icon: '↻',
        title: 'ACCELEROMETER',
        unit: 'Acceleration including gravity (m/s²)',
    },
    { key: 'rotation', icon: '⌁', title: 'GYROSCOPE', unit: 'Rotation rate (°/s)' },
    { key: 'orientation', icon: '◎', title: 'ORIENTATION', unit: 'Device orientation (degrees)' },
];

export default function SensorCards({ data }: { data: SensorData }): JSX.Element {
    return (
        <div className="sensor-grid">
            {cards.map(({ key, icon, title, unit }) => (
                <article className="sensor-card" key={key}>
                    <div className="sensor-card-heading">
                        <span className="sensor-icon">{icon}</span>
                        <div>
                            <h3>{title}</h3>
                            <p>{unit}</p>
                        </div>
                    </div>
                    <SensorValuesView values={data[key]} />
                </article>
            ))}
        </div>
    );
}

function SensorValuesView({ values }: { values: SensorValues }): JSX.Element {
    return (
        <div className="sensor-values">
            {(['x', 'y', 'z'] as const).map((axis) => (
                <div key={axis}>
                    <span>{axis.toUpperCase()}</span>
                    <strong>{formatValue(values[axis])}</strong>
                </div>
            ))}
        </div>
    );
}
