import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { InfoGroup } from '@/components/profile/edit/InfoGroup';
import { InfoRow } from '@/components/profile/edit/InfoRow';
import { TextSheet } from '@/components/profile/edit/TextSheet';
import { PERSONAL_LIMITS } from '@/hooks/useEditProfile';
import type { Personal, PersonalField } from '@/hooks/useEditProfile';

type PersonalCardProps = {
  personal: Personal;
  /** Fields that fail the client-side check. */
  errors: Partial<Record<PersonalField, 'required'>>;
  /** True when the server flagged the (lower-cased) field name. */
  serverFlagged: (field: string) => boolean;
  onChange: (field: PersonalField, value: string) => void;
};

/** First name, last name and phone, the fields PUT /users/me saves; each opens a one-field sheet. */
export function PersonalCard({ personal, errors, serverFlagged, onChange }: PersonalCardProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<PersonalField | null>(null);
  const close = () => setOpen(null);
  const rejected = t('editProfile.errors.rejected');

  return (
    <>
      <InfoGroup title={t('mixProfile.personal')}>
        <InfoRow
          label={t('editProfile.firstName')}
          value={personal.firstName}
          error={errors.firstName ? t('editProfile.errors.required') : serverFlagged('firstName') ? rejected : undefined}
          onPress={() => setOpen('firstName')}
        />
        <InfoRow
          label={t('editProfile.lastName')}
          value={personal.lastName}
          error={errors.lastName ? t('editProfile.errors.required') : serverFlagged('lastName') ? rejected : undefined}
          onPress={() => setOpen('lastName')}
        />
        <InfoRow
          label={t('editProfile.phone')}
          value={personal.phone}
          error={serverFlagged('phoneNumber') ? rejected : undefined}
          onPress={() => setOpen('phone')}
        />
      </InfoGroup>
      <TextSheet
        visible={open === 'firstName'}
        title={t('editProfile.firstName')}
        value={personal.firstName}
        maxLength={PERSONAL_LIMITS.name}
        required
        inputProps={{ autoCapitalize: 'words', autoComplete: 'given-name', textContentType: 'givenName' }}
        onSave={(value) => onChange('firstName', value)}
        onClose={close}
      />
      <TextSheet
        visible={open === 'lastName'}
        title={t('editProfile.lastName')}
        value={personal.lastName}
        maxLength={PERSONAL_LIMITS.name}
        required
        inputProps={{ autoCapitalize: 'words', autoComplete: 'family-name', textContentType: 'familyName' }}
        onSave={(value) => onChange('lastName', value)}
        onClose={close}
      />
      <TextSheet
        visible={open === 'phone'}
        title={t('editProfile.phone')}
        value={personal.phone}
        maxLength={PERSONAL_LIMITS.phone}
        placeholder={t('editProfile.phonePlaceholder')}
        inputProps={{ keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber' }}
        onSave={(value) => onChange('phone', value)}
        onClose={close}
      />
    </>
  );
}
