import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { useTheme } from '@/theme';

import { MessageAvatar } from './MessageAvatar';

type ChatHeaderProps = {
  name: string | undefined;
  roles: string[] | undefined;
  onBack: () => void;
};

/** Back button, the coach's role-tinted avatar and their name as the screen title. */
export function ChatHeader({ name, roles, onBack }: ChatHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <MixHeader
      title={name ?? ''}
      backLabel={t('chat.back')}
      onBack={onBack}
      leading={<MessageAvatar name={name} roles={roles} size={theme.sizes.backButton + theme.spacing.xxs} />}
    />
  );
}
