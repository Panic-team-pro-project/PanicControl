import { Fragment, useState } from 'react';
import type { ControllerLayout, ControllerSDK } from 'sdk';
import { LAYOUT_WAITING_MESSAGE, componentKey, layoutAnnouncement } from './controllerLayoutUi';
import { renderControllerComponent } from './controllerRegistry';

interface ControllerLayoutViewProps {
    layout: ControllerLayout | null;
    sdk: ControllerSDK;
    disabled?: boolean;
}

export default function ControllerLayoutView({ layout, sdk, disabled }: ControllerLayoutViewProps) {
    const [previousLayout, setPreviousLayout] = useState(layout);
    const [generation, setGeneration] = useState(0);

    if (layout !== previousLayout) {
        setPreviousLayout(layout);
        setGeneration((current) => current + 1);
    }

    return (
        <section aria-label="Manette du jeu">
            <p className="sr-only" aria-live="polite">
                {layout ? layoutAnnouncement(layout) : ''}
            </p>
            {layout ? (
                layout.components.map((spec) => (
                    <Fragment key={componentKey(spec, generation)}>
                        {renderControllerComponent(spec, sdk, disabled)}
                    </Fragment>
                ))
            ) : (
                <p>{LAYOUT_WAITING_MESSAGE}</p>
            )}
        </section>
    );
}
