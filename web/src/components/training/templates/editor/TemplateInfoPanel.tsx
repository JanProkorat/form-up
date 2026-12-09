import { useTranslation } from 'react-i18next';

/** The "Template info" tab. The fields (name, description, goal, level, training days) are #2565's; this is its slot. */
export default function TemplateInfoPanel() {
  const { t } = useTranslation();
  return (
    <div data-testid="template-info-slot" className="flex flex-col gap-2 px-4 pt-4">
      <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.info.placeholder')}</p>
    </div>
  );
}
