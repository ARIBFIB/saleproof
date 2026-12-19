"use client";

import { Modal } from "antd";

type Props = {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Ant Design Modal: focus trap, Escape, backdrop click and focus return are built in.
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal
      open={open}
      title={title}
      onOk={onConfirm}
      onCancel={onCancel}
      okText={confirmLabel}
      cancelText={cancelLabel}
      okButtonProps={{ danger }}
      centered
      width={420}
      maskClosable
      destroyOnHidden
    >
      {message ? <p style={{ margin: 0 }}>{message}</p> : null}
    </Modal>
  );
}
