// Notification system for the application
export function showNotification(message, type = 'info', duration = 5000) {
  // Create notification container if it doesn't exist
  let notificationContainer = document.getElementById('notification-container');
  
  if (!notificationContainer) {
    notificationContainer = document.createElement('div');
    notificationContainer.id = 'notification-container';
    notificationContainer.style.position = 'fixed';
    notificationContainer.style.top = '20px';
    notificationContainer.style.right = '20px';
    notificationContainer.style.zIndex = '9999';
    document.body.appendChild(notificationContainer);
  }

  // Create notification element
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.style.cssText = `
    position: relative;
    padding: 15px 20px;
    margin-bottom: 10px;
    border-radius: 4px;
    color: white;
    background: ${getNotificationColor(type)};
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    transform: translateX(120%);
    transition: transform 0.3s ease-in-out;
    max-width: 350px;
    display: flex;
    align-items: center;
    animation: slideIn 0.3s forwards;
  `;

  // Add icon based on notification type
  const icon = document.createElement('i');
  icon.className = getNotificationIcon(type);
  icon.style.marginRight = '10px';
  icon.style.fontSize = '1.2em';
  notification.appendChild(icon);

  // Add message
  const messageEl = document.createElement('span');
  messageEl.textContent = message;
  messageEl.style.flex = '1';
  notification.appendChild(messageEl);

  // Add close button
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '&times;';
  closeBtn.style.background = 'none';
  closeBtn.style.border = 'none';
  closeBtn.style.color = 'white';
  closeBtn.style.fontSize = '1.2em';
  closeBtn.style.cursor = 'pointer';
  closeBtn.style.marginLeft = '10px';
  closeBtn.style.padding = '0 5px';
  closeBtn.style.borderRadius = '50%';
  closeBtn.style.lineHeight = '1';
  closeBtn.onmouseover = () => {
    closeBtn.style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
  };
  closeBtn.onmouseout = () => {
    closeBtn.style.backgroundColor = 'transparent';
  };
  closeBtn.onclick = () => removeNotification(notification);
  notification.appendChild(closeBtn);

  // Add to container
  notificationContainer.appendChild(notification);

  // Auto-remove notification after duration
  if (duration > 0) {
    setTimeout(() => {
      removeNotification(notification);
    }, duration);
  }

  // Add CSS for slide-in animation
  if (!document.getElementById('notification-styles')) {
    const style = document.createElement('style');
    style.id = 'notification-styles';
    style.textContent = `
      @keyframes slideIn {
        to { transform: translateX(0); }
      }
      @keyframes slideOut {
        from { transform: translateX(0); }
        to { transform: translateX(120%); }
      }
      .notification.success { background-color: #28a745; }
      .notification.error { background-color: #dc3545; }
      .notification.warning { background-color: #ffc107; color: #212529; }
      .notification.info { background-color: #17a2b8; }
    `;
    document.head.appendChild(style);
  }

  return notification;
}

function removeNotification(notification) {
  if (!notification) return;
  
  // Add slide-out animation
  notification.style.animation = 'slideOut 0.3s forwards';
  
  // Remove from DOM after animation completes
  setTimeout(() => {
    if (notification && notification.parentNode) {
      notification.parentNode.removeChild(notification);
    }
  }, 300);
}

function getNotificationColor(type) {
  const colors = {
    success: '#28a745',
    error: '#dc3545',
    warning: '#ffc107',
    info: '#17a2b8'
  };
  return colors[type] || '#6c757d';
}

function getNotificationIcon(type) {
  const icons = {
    success: 'fas fa-check-circle',
    error: 'fas fa-exclamation-circle',
    warning: 'fas fa-exclamation-triangle',
    info: 'fas fa-info-circle'
  };
  return icons[type] || 'fas fa-info-circle';
}

// Export as default for easier importing
export default {
  success: (message, duration) => showNotification(message, 'success', duration),
  error: (message, duration) => showNotification(message, 'error', duration),
  warning: (message, duration) => showNotification(message, 'warning', duration),
  info: (message, duration) => showNotification(message, 'info', duration)
};
