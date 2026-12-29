import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Translate from '@docusaurus/Translate';
import Lottie from 'lottie-react';
import code from '@site/static/lotties/code.json';
import easy from '@site/static/lotties/easy.json';
import focus from '@site/static/lotties/focus.json';
import retries from '@site/static/lotties/retries.json';

import styles from './styles.module.css';

type FeatureItem = {
  title: ReactNode;
  lottie: unknown;
  description: ReactNode;
};

function Feature({title, description, lottie}: FeatureItem): ReactNode {
  return (
    <div className={clsx('col col--3')}>
      <div className="text--center" aria-hidden="true">
        <Lottie animationData={lottie} loop style={{height: 240}} />
      </div>
      <div className="text--center padding-horiz--md">
        <h2 className={styles.featureTitle}>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          <Feature
            title={<Translate id="features.brokers.title">One API for every broker</Translate>}
            lottie={easy}
            description={
              <Translate id="features.brokers.description">
                Kafka, Amazon SQS and Google Cloud Pub/Sub are one middleware each. The way you write and run a
                worker stays the same.
              </Translate>
            }
          />
          <Feature
            title={<Translate id="features.focus.title">Focus on what matters</Translate>}
            lottie={focus}
            description={
              <Translate id="features.focus.description">
                Your handler receives a message and returns an error. Everything else lives in middlewares, so you can
                test just your business logic.
              </Translate>
            }
          />
          <Feature
            title={<Translate id="features.builtin.title">Backoff and graceful shutdown</Translate>}
            lottie={retries}
            description={
              <Translate id="features.builtin.description">
                Slow down when things go wrong and stop cleanly on a signal. They are one line each.
              </Translate>
            }
          />
          <Feature
            title={<Translate id="features.middleware.title">Write your own middlewares</Translate>}
            lottie={code}
            description={
              <Translate id="features.middleware.description">
                A middleware is a single method. Have a problem we did not solve? Write your own, and send us a PR if it
                would help others.
              </Translate>
            }
          />
        </div>
      </div>
    </section>
  );
}
