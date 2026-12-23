import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { TrainingPlanTemplateDetailDto } from '@/api/generated';
import TrainingPlanEditorShell from '@/components/training/plan-editor/TrainingPlanEditorShell';
import TemplateInfoPanel from '@/components/training/templates/editor/TemplateInfoPanel';
import { buildUpdateRequest, docFromDetail, type TemplateDoc } from '@/components/training/templates/editor/templateEditorModel';
import { useUpdateTrainingTemplate } from '@/hooks/useTrainingTemplatesQueries';

export const VERSION_CONFLICT_CODE = 'TRAINING_PLAN_TEMPLATE_VERSION_CONFLICT';

function serverInfoFrom(detail: TrainingPlanTemplateDetailDto) {
  return { usedByClientCount: detail.usedByClientCount ?? 0, bodyParts: detail.exerciseBodyParts, visibility: detail.visibility };
}

interface Props {
  template: TrainingPlanTemplateDetailDto;
  /** Refetches the server copy and remounts the editor on it, dropping the local edits. */
  onReload: () => void;
}

/** The editor for one loaded training template. Mounted once per load. */
export default function TrainingTemplateEditor({ template, onReload }: Props) {
  const { t } = useTranslation();
  const templateId = template.templateId ?? '';
  const readOnly = template.isOwnedByCurrentUser === false;

  const [initial] = useState(() => docFromDetail(template));
  const [version, setVersion] = useState(template.version ?? 0);
  // Server facts shown on the Template info tab; outside the undo document, refreshed from each save response.
  const [serverInfo, setServerInfo] = useState(() => serverInfoFrom(template));
  const updateMutation = useUpdateTrainingTemplate();

  async function save(doc: TemplateDoc): Promise<TemplateDoc> {
    const saved = await updateMutation.mutateAsync({ templateId, request: buildUpdateRequest(doc, version) });
    setVersion(saved.version ?? version + 1);
    setServerInfo(serverInfoFrom(saved));
    return docFromDetail(saved);
  }

  return (
    <TrainingPlanEditorShell
      initialDoc={initial}
      readOnly={readOnly}
      backTo="/training-templates"
      onSave={save}
      saving={updateMutation.isPending}
      versionConflictCode={VERSION_CONFLICT_CODE}
      conflictToast={`apiErrors.${VERSION_CONFLICT_CODE}`}
      onReload={onReload}
      bodyParts={serverInfo.bodyParts}
      sideTabs={({ doc, edit, weekNumber }, library) => [
        {
          id: 'info',
          label: t('trainingTemplates.editor.panel.info'),
          icon: Info,
          content: (
            <TemplateInfoPanel
              doc={doc}
              edit={edit}
              readOnly={readOnly}
              weekNumber={weekNumber}
              usedByClientCount={serverInfo.usedByClientCount}
              bodyParts={serverInfo.bodyParts}
              visibility={serverInfo.visibility}
            />
          ),
        },
        ...(library ? [library] : []),
      ]}
    />
  );
}
