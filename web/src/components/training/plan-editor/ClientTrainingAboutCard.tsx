import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { OnboardingDataDto } from '@/api/generated';
import { splitAllergies } from '@/components/client-detail/nutrition/nutritionProfile';
import { ALLERGY_CHIP_CLASS } from '@/components/client-plan-editor/onboardingChipClasses';

function Row({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <div data-testid={testId} className="flex gap-2.5 text-meta leading-snug">
      <span className="w-23 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 font-semibold text-ink">{children}</span>
    </div>
  );
}

/** What the client's onboarding says about training; an unanswered question has no row. */
export default function ClientTrainingAboutCard({ clientFirstName, onboarding }: { clientFirstName: string; onboarding?: OnboardingDataDto }) {
  const { t } = useTranslation();
  const headingId = useId();
  const value = (code: string) => t(`clients.values.${code}`, { defaultValue: code });
  const injuries = splitAllergies(onboarding?.injuries ?? '').filter((code) => code.toLowerCase() !== 'none');

  return (
    <section aria-labelledby={headingId} data-testid="about-client" className="flex flex-col gap-2">
      <h2 id={headingId} className="text-label font-bold tracking-label text-ink-2 uppercase">
        {t('clientPlanEditor.info.about.heading', { name: clientFirstName })}
      </h2>
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
        {!onboarding && <p className="text-meta text-muted-foreground">{t('clientDetail.nutrition.profile.empty')}</p>}
        {onboarding?.primaryGoal && (
          <Row label={t('clientPlanEditor.info.about.goal')} testId="about-goal">
            {value(onboarding.primaryGoal)}
          </Row>
        )}
        {onboarding?.planExperience && (
          <Row label={t('clientTrainingEditor.info.experience')} testId="about-experience">
            {value(onboarding.planExperience)}
          </Row>
        )}
        {injuries.length > 0 && (
          <Row label={t('clientTrainingEditor.info.injuries')} testId="about-injuries">
            <ul className="flex flex-wrap">
              {injuries.map((injury, index) => (
                <li key={`${index}-${injury}`} className={ALLERGY_CHIP_CLASS}>
                  {value(injury)}
                </li>
              ))}
            </ul>
          </Row>
        )}
        {onboarding?.desiredTrainingFrequency && (
          <Row label={t('clientTrainingEditor.info.frequency')} testId="about-frequency">
            {value(onboarding.desiredTrainingFrequency)}
          </Row>
        )}
      </div>
    </section>
  );
}
