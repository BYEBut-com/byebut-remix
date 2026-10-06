# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - Windows Screen Time Tracker
Implements real screen time tracking for Windows applications.
"""

import time
import logging
import json
import os
from datetime import datetime, timedelta
from collections import defaultdict
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass, asdict
import win32gui
import win32process
import win32api
import win32con
import psutil

logger = logging.getLogger(__name__)


@dataclass
class AppUsage:
    """Represents usage data for a specific application"""
    app_name: str
    executable_path: str
    total_seconds: float
    session_count: int
    last_used: str
    category: Optional[str] = None


@dataclass
class DailyUsage:
    """Represents daily screen time summary"""
    date: str
    total_seconds: float
    app_usage: Dict[str, AppUsage]
    active_hours: List[int]


class WindowsScreenTimeTracker:
    """
    Windows-specific screen time tracker using:
    - Win32 API for active window detection
    - psutil for process information
    - JSON storage for persistence
    """
    
    def __init__(self, state_dir: str = None):
        self.tracking_active = False
        self.current_window = None
        self.current_process = None
        self.session_start_time = None
        self.app_usage_data: Dict[str, AppUsage] = {}
        self.daily_usage: Dict[str, DailyUsage] = {}
        
        # Tracking settings
        self.check_interval = 5  # Check every 5 seconds
        self.inactivity_threshold = 30  # 30 seconds of inactivity pauses tracking
        
        # State persistence
        self.state_dir = state_dir or os.path.dirname(os.path.abspath(__file__))
        self.usage_file = os.path.join(self.state_dir, 'screen_time_usage.json')
        self.daily_file = os.path.join(self.state_dir, 'daily_usage.json')
        
        # Load existing data
        self.load_usage_data()
        self.load_daily_usage()
        
        # Common app categories
        self.app_categories = {
            'browsers': ['chrome.exe', 'firefox.exe', 'msedge.exe', 'opera.exe'],
            'games': ['steam.exe', 'epicgameslauncher.exe', 'minecraft.exe', 'fortnite.exe'],
            'social': ['discord.exe', 'slack.exe', 'teams.exe', 'zoom.exe'],
            'productivity': ['winword.exe', 'excel.exe', 'powerpnt.exe', 'notepad.exe'],
            'media': ['spotify.exe', 'netflix.exe', 'vlc.exe', 'itunes.exe'],
        }
    
    def start_tracking(self) -> bool:
        """Start screen time tracking"""
        try:
            if self.tracking_active:
                logger.warning("Screen time tracking is already active")
                return True
            
            logger.info("Starting screen time tracking")
            self.tracking_active = True
            self.session_start_time = time.time()
            
            # Initialize today's daily usage if not exists
            today = datetime.now().strftime('%Y-%m-%d')
            if today not in self.daily_usage:
                self.daily_usage[today] = DailyUsage(
                    date=today,
                    total_seconds=0.0,
                    app_usage={},
                    active_hours=[]
                )
            
            return True
            
        except Exception as e:
            logger.error(f"Failed to start screen time tracking: {e}")
            return False
    
    def stop_tracking(self) -> bool:
        """Stop screen time tracking and save data"""
        try:
            if not self.tracking_active:
                logger.warning("Screen time tracking is not active")
                return True
            
            logger.info("Stopping screen time tracking")
            self.tracking_active = False
            
            # Save data
            self.save_usage_data()
            self.save_daily_usage()
            
            return True
            
        except Exception as e:
            logger.error(f"Failed to stop screen time tracking: {e}")
            return False
    
    def track_active_window(self) -> Optional[AppUsage]:
        """
        Track the currently active window and update usage data.
        Returns the current app usage if tracking is active.
        """
        if not self.tracking_active:
            return None
        
        try:
            # Get active window handle
            hwnd = win32gui.GetForegroundWindow()
            if not hwnd:
                return None
            
            # Get process ID from window handle
            _, pid = win32process.GetWindowThreadProcessId(hwnd)
            
            # Get process information
            try:
                process = psutil.Process(pid)
                app_name = process.name()
                exe_path = process.exe()
                
                # Check if this is the same as previous
                if self.current_window == exe_path and self.current_process == pid:
                    # Same app, continue tracking time
                    self._update_app_usage(app_name, exe_path, self.check_interval)
                    return self.app_usage_data.get(exe_path)
                
                # Different app, finalize previous app session
                if self.current_window:
                    self._finalize_app_session()
                
                # Start tracking new app
                self.current_window = exe_path
                self.current_process = pid
                self._update_app_usage(app_name, exe_path, 0)
                
                # Update daily usage
                today = datetime.now().strftime('%Y-%m-%d')
                if today in self.daily_usage:
                    current_hour = datetime.now().hour
                    if current_hour not in self.daily_usage[today].active_hours:
                        self.daily_usage[today].active_hours.append(current_hour)
                
                return self.app_usage_data.get(exe_path)
                
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                logger.debug(f"Process {pid} no longer accessible")
                self.current_window = None
                self.current_process = None
                return None
                
        except Exception as e:
            logger.error(f"Error tracking active window: {e}")
            return None
    
    def _update_app_usage(self, app_name: str, exe_path: str, seconds: float) -> None:
        """Update usage data for an application"""
        if exe_path not in self.app_usage_data:
            self.app_usage_data[exe_path] = AppUsage(
                app_name=app_name,
                executable_path=exe_path,
                total_seconds=0.0,
                session_count=0,
                last_used=datetime.now().isoformat(),
                category=self._categorize_app(app_name)
            )
        
        # Update usage time
        self.app_usage_data[exe_path].total_seconds += seconds
        self.app_usage_data[exe_path].last_used = datetime.now().isoformat()
        
        # Update daily total
        today = datetime.now().strftime('%Y-%m-%d')
        if today in self.daily_usage:
            self.daily_usage[today].total_seconds += seconds
            
            # Update app usage in daily data
            if exe_path not in self.daily_usage[today].app_usage:
                self.daily_usage[today].app_usage[exe_path] = AppUsage(
                    app_name=app_name,
                    executable_path=exe_path,
                    total_seconds=0.0,
                    session_count=0,
                    last_used=datetime.now().isoformat(),
                    category=self._categorize_app(app_name)
                )
            
            self.daily_usage[today].app_usage[exe_path].total_seconds += seconds
    
    def _finalize_app_session(self) -> None:
        """Finalize tracking session for the previous app"""
        if self.current_window and self.current_window in self.app_usage_data:
            self.app_usage_data[self.current_window].session_count += 1
            logger.debug(f"Finalized session for {self.current_window}")
    
    def _categorize_app(self, app_name: str) -> Optional[str]:
        """Categorize application based on executable name"""
        app_name_lower = app_name.lower()
        
        for category, apps in self.app_categories.items():
            if any(app in app_name_lower for app in apps):
                return category
        
        return 'other'
    
    def get_today_usage(self) -> Optional[DailyUsage]:
        """Get today's screen time usage"""
        today = datetime.now().strftime('%Y-%m-%d')
        return self.daily_usage.get(today)
    
    def get_total_screen_time(self) -> float:
        """Get total screen time in seconds for today"""
        today_usage = self.get_today_usage()
        return today_usage.total_seconds if today_usage else 0.0
    
    def get_app_usage_today(self) -> Dict[str, AppUsage]:
        """Get application usage for today"""
        today_usage = self.get_today_usage()
        return today_usage.app_usage if today_usage else {}
    
    def get_top_apps_today(self, limit: int = 10) -> List[AppUsage]:
        """Get top applications by usage time for today"""
        app_usage = self.get_app_usage_today()
        sorted_apps = sorted(
            app_usage.values(),
            key=lambda x: x.total_seconds,
            reverse=True
        )
        return sorted_apps[:limit]
    
    def get_usage_by_category(self) -> Dict[str, float]:
        """Get usage time grouped by category for today"""
        app_usage = self.get_app_usage_today()
        category_usage = defaultdict(float)
        
        for app_data in app_usage.values():
            category = app_data.category or 'other'
            category_usage[category] += app_data.total_seconds
        
        return dict(category_usage)
    
    def get_weekly_usage(self) -> Dict[str, DailyUsage]:
        """Get daily usage for the past 7 days"""
        weekly_usage = {}
        today = datetime.now()
        
        for i in range(7):
            date = (today - timedelta(days=i)).strftime('%Y-%m-%d')
            if date in self.daily_usage:
                weekly_usage[date] = self.daily_usage[date]
        
        return weekly_usage
    
    def get_usage_summary(self) -> Dict:
        """Get a comprehensive usage summary"""
        today_usage = self.get_today_usage()
        total_time = self.get_total_screen_time()
        
        return {
            'today': {
                'date': datetime.now().strftime('%Y-%m-%d'),
                'total_seconds': total_time,
                'total_hours': total_time / 3600,
                'total_minutes': total_time / 60,
                'app_count': len(self.get_app_usage_today()),
                'top_apps': [
                    {
                        'name': app.app_name,
                        'seconds': app.total_seconds,
                        'category': app.category
                    }
                    for app in self.get_top_apps_today(5)
                ],
                'category_breakdown': self.get_usage_by_category()
            },
            'weekly': {
                'total_seconds': sum(
                    day.total_seconds for day in self.get_weekly_usage().values()
                ),
                'daily_average': sum(
                    day.total_seconds for day in self.get_weekly_usage().values()
                ) / 7 if self.get_weekly_usage() else 0
            },
            'tracking': {
                'active': self.tracking_active,
                'session_start': self.session_start_time,
                'current_app': self.current_window
            }
        }
    
    def reset_today_usage(self) -> bool:
        """Reset today's usage data"""
        try:
            today = datetime.now().strftime('%Y-%m-%d')
            if today in self.daily_usage:
                del self.daily_usage[today]
                self.save_daily_usage()
                logger.info(f"Reset usage data for {today}")
                return True
            return False
        except Exception as e:
            logger.error(f"Failed to reset today's usage: {e}")
            return False
    
    def load_usage_data(self) -> None:
        """Load usage data from file"""
        try:
            if os.path.exists(self.usage_file):
                with open(self.usage_file, 'r') as f:
                    data = json.load(f)
                    # Convert dict back to AppUsage objects
                    for exe_path, app_data in data.items():
                        self.app_usage_data[exe_path] = AppUsage(**app_data)
                logger.info(f"Loaded usage data for {len(self.app_usage_data)} applications")
        except Exception as e:
            logger.error(f"Failed to load usage data: {e}")
    
    def save_usage_data(self) -> None:
        """Save usage data to file"""
        try:
            # Convert AppUsage objects to dict
            data = {
                exe_path: asdict(app_data)
                for exe_path, app_data in self.app_usage_data.items()
            }
            
            with open(self.usage_file, 'w') as f:
                json.dump(data, f, indent=2)
            
            logger.info("Saved usage data")
        except Exception as e:
            logger.error(f"Failed to save usage data: {e}")
    
    def load_daily_usage(self) -> None:
        """Load daily usage from file"""
        try:
            if os.path.exists(self.daily_file):
                with open(self.daily_file, 'r') as f:
                    data = json.load(f)
                    # Convert dict back to DailyUsage objects
                    for date, daily_data in data.items():
                        app_usage = {
                            exe_path: AppUsage(**app_data)
                            for exe_path, app_data in daily_data['app_usage'].items()
                        }
                        self.daily_usage[date] = DailyUsage(
                            date=daily_data['date'],
                            total_seconds=daily_data['total_seconds'],
                            app_usage=app_usage,
                            active_hours=daily_data['active_hours']
                        )
                logger.info(f"Loaded daily usage for {len(self.daily_usage)} days")
        except Exception as e:
            logger.error(f"Failed to load daily usage: {e}")
    
    def save_daily_usage(self) -> None:
        """Save daily usage to file"""
        try:
            # Convert DailyUsage objects to dict
            data = {}
            for date, daily_data in self.daily_usage.items():
                app_usage_dict = {
                    exe_path: asdict(app_data)
                    for exe_path, app_data in daily_data.app_usage.items()
                }
                data[date] = {
                    'date': daily_data.date,
                    'total_seconds': daily_data.total_seconds,
                    'app_usage': app_usage_dict,
                    'active_hours': daily_data.active_hours
                }
            
            with open(self.daily_file, 'w') as f:
                json.dump(data, f, indent=2)
            
            logger.info("Saved daily usage data")
        except Exception as e:
            logger.error(f"Failed to save daily usage: {e}")
    
    def cleanup_old_data(self, days_to_keep: int = 30) -> int:
        """Remove usage data older than specified days"""
        try:
            cutoff_date = (datetime.now() - timedelta(days=days_to_keep)).strftime('%Y-%m-%d')
            removed_count = 0
            
            # Remove old daily usage
            dates_to_remove = [
                date for date in self.daily_usage.keys()
                if date < cutoff_date
            ]
            
            for date in dates_to_remove:
                del self.daily_usage[date]
                removed_count += 1
            
            if removed_count > 0:
                self.save_daily_usage()
                logger.info(f"Cleaned up {removed_count} days of old usage data")
            
            return removed_count
            
        except Exception as e:
            logger.error(f"Failed to cleanup old data: {e}")
            return 0


# ============================================================================
# TESTING
# ============================================================================

if __name__ == "__main__":
    # Test the screen time tracker
    logging.basicConfig(level=logging.DEBUG)
    
    tracker = WindowsScreenTimeTracker()
    
    print("Testing Windows Screen Time Tracker")
    print("=" * 50)
    
    # Test tracking
    print("\n1. Starting tracking for 10 seconds...")
    tracker.start_tracking()
    
    for i in range(10):
        tracker.track_active_window()
        time.sleep(1)
        print(f"Tracking... {i+1}/10")
    
    tracker.stop_tracking()
    print("✓ Tracking completed")
    
    # Test usage summary
    print("\n2. Getting usage summary...")
    summary = tracker.get_usage_summary()
    print(f"Today's total time: {summary['today']['total_minutes']:.2f} minutes")
    print(f"Top apps: {[app['name'] for app in summary['today']['top_apps']]}")
    print(f"Category breakdown: {summary['today']['category_breakdown']}")
    
    # Test weekly usage
    print("\n3. Getting weekly usage...")
    weekly = tracker.get_weekly_usage()
    print(f"Weekly days tracked: {len(weekly)}")
    
    # Test cleanup
    print("\n4. Testing cleanup of old data...")
    removed = tracker.cleanup_old_data(days_to_keep=7)
    print(f"Removed {removed} days of old data")
    
    print("\n" + "=" * 50)
    print("Testing completed!")
