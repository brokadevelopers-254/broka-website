"use client";

import { useState } from "react";
import type { Store, StoreSetupStep } from "@/lib/store-setup/types";
import { stepSubtitle, stepTitle } from "@/lib/store-setup/types";
import { StoreImagePickerProvider } from "./StoreImagePicker";
import { StoreStepContent } from "./StoreStepViews";
import { StoreWizardScaffold } from "./StoreWizardScaffold";
import { useStoreFormController } from "./useStoreFormController";

export function StoreEditView({
  store,
  step,
  onSaved,
  onClose,
}: {
  store: Store;
  step: StoreSetupStep;
  onSaved: (store: Store) => void;
  onClose: () => void;
}) {
  const c = useStoreFormController({ userId: store.id, mode: "edit", existingStore: store });
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const { store: updated, problem } = await c.saveSection(step);
    if (updated) {
      onSaved(updated);
      return;
    }
    setError(problem?.message ?? "Something went wrong. Try again.");
  };

  return (
    <StoreImagePickerProvider
      physical={c.state.storeType === "physical"}
      photoCount={c.state.photos.length}
      onSetLogo={(b) => void c.actions.setLogoBlob(b)}
      onSetCover={(b) => void c.actions.setCoverBlob(b)}
      onAddPhotos={(bs) => void c.actions.addPhotoBlobs(bs)}
      onReplacePhoto={(i, b) => void c.actions.replacePhotoBlob(i, b)}
    >
      <StoreWizardScaffold
        flowTitle={store.name}
        position={0}
        total={1}
        title={stepTitle(step)}
        subtitle={stepSubtitle(step)}
        onClose={onClose}
        onNext={() => void save()}
        nextLabel="Save"
        nextIcon="check"
        loading={c.busy}
        error={error}
        nextTestId="store-save-section"
        stepKey={`edit-${step}`}
      >
        <StoreStepContent c={c} step={step} onEdit={() => undefined} onError={(m) => setError(m)} />
      </StoreWizardScaffold>
    </StoreImagePickerProvider>
  );
}
