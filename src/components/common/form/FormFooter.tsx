import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";

type FormFooterProps = {
  submitting?: boolean;
  submitDisabled?: boolean;
  submitText?: string;
  submittingText?: string;
  onCancel?: () => void;
};

export default function FormFooter({
  submitting = false,
  submitDisabled = false,
  submitText = "保存",
  submittingText = "正在保存...",
  onCancel,
}: FormFooterProps) {
  return (
    <div className="flex justify-end gap-3 border-t pt-4">
      {onCancel && (
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </Button>
      )}

      <Button
        type="submit"
        disabled={submitting || submitDisabled}
      >
        <Save />

        {submitting ? submittingText : submitText}
      </Button>
    </div>
  );
}