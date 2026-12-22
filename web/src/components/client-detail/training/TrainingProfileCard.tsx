import { useTranslation } from 'react-i18next';
import type { OnboardingDataDto } from '@/api/generated';
import { splitAllergies } from '@/components/client-detail/nutrition/nutritionProfile';
import ProfileCard, { ALERT_CHIP_CLASS, ChipList, ProfileSection } from '@/components/client-detail/plan-tab/ProfileCard';

interface Props {
  clientFirstName: string;
  /** Undefined until the client has onboarding answers. */
  onboarding?: OnboardingDataDto;
}

/** The client's experience, injuries and availability, as answered in onboarding. */
export default function TrainingProfileCard({ clientFirstName, onboarding }: Props) {
  const { t, i18n } = useTranslation();
  const value = (code: string) => t(`clients.values.${code}`, { defaultValue: code });
  const none = t('clientDetail.training.profile.none');

  const experience: string[] = [];
  if (onboarding?.planExperience) {
    experience.push(value(onboarding.planExperience));
  }
  if (onboarding?.currentTrainingFrequency) {
    experience.push(
      t('clientDetail.training.profile.currentFrequency', { value: value(onboarding.currentTrainingFrequency) }),
    );
  }
  // The onboarding's "no injuries" answer is stored as the value "none".
  const injuries = splitAllergies(onboarding?.injuries)
    .filter((code) => code.toLowerCase() !== 'none')
    .map(value);
  const availability = onboarding?.desiredTrainingFrequency ? [value(onboarding.desiredTrainingFrequency)] : [];

  return (
    <ProfileCard appearance="flat" heading={t('clientDetail.training.profile.heading', { name: clientFirstName })}>
      {!onboarding ? (
        <p className="text-body text-muted-foreground">{t('clientDetail.training.profile.empty')}</p>
      ) : (
        <>
          <ProfileSection label={t('clientTrainingEditor.info.experience')}>
            <ChipList items={experience} emptyLabel={none} />
          </ProfileSection>
          <ProfileSection label={t('clientTrainingEditor.info.injuries')}>
            <ChipList items={injuries} className={ALERT_CHIP_CLASS} emptyLabel={none} />
          </ProfileSection>
          <ProfileSection label={t('clientDetail.training.profile.availability')}>
            <ChipList items={availability} emptyLabel={none} />
          </ProfileSection>
          <p className="text-caption text-muted-foreground">
            {onboarding.dateUpdated
              ? t('clientDetail.training.profile.sourceUpdated', {
                  date: new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }).format(
                    new Date(onboarding.dateUpdated),
                  ),
                })
              : t('clientDetail.training.profile.source')}
          </p>
        </>
      )}
    </ProfileCard>
  );
}
