"""
Calendar API Routes

Provides holiday information from Google Calendar API.
"""

from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional
import httpx
import os
from datetime import datetime
from pydantic import BaseModel

router = APIRouter(prefix="/api/calendar", tags=["calendar"])

# Google Calendar API Configuration
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
# US Holidays calendar ID
HOLIDAY_CALENDAR_ID = "en.usa%23holiday%40group.v.calendar.google.com"
CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3"


class HolidayEvent(BaseModel):
    id: str
    summary: str
    description: Optional[str] = None
    start_date: str
    end_date: str
    is_all_day: bool = True


@router.get("/holidays")
async def get_holidays(
    year: Optional[int] = Query(None, description="Year to fetch holidays for"),
    month: Optional[int] = Query(None, ge=1, le=12, description="Month to fetch holidays for (1-12)"),
    calendar_id: Optional[str] = Query(None, description="Calendar ID for specific country holidays")
):
    """
    Fetch holidays from Google Calendar API
    
    Args:
        year: Optional year (defaults to current year)
        month: Optional month (defaults to current month)
        calendar_id: Optional calendar ID (defaults to US holidays)
    
    Returns:
        List of holiday events
    """
    if not GOOGLE_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Google API key not configured. Please set GOOGLE_API_KEY in environment variables."
        )
    
    # Default to current year and month if not provided
    now = datetime.now()
    year = year or now.year
    month = month or now.month
    
    # Use provided calendar_id or default to US holidays
    cal_id = calendar_id or HOLIDAY_CALENDAR_ID
    # URL encode the calendar ID
    import urllib.parse
    encoded_cal_id = urllib.parse.quote(cal_id, safe='')
    
    # Calculate start and end of the month
    start_date = datetime(year, month, 1)
    if month == 12:
        end_date = datetime(year + 1, 1, 1)
    else:
        end_date = datetime(year, month + 1, 1)
    
    # Format dates for API
    time_min = start_date.isoformat() + "Z"
    time_max = end_date.isoformat() + "Z"
    
    # Build API URL
    url = f"{CALENDAR_API_BASE}/calendars/{encoded_cal_id}/events"
    params = {
        "key": GOOGLE_API_KEY,
        "timeMin": time_min,
        "timeMax": time_max,
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": 50
    }
    
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(url, params=params)
            
            if response.status_code != 200:
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"Failed to fetch holidays from Google Calendar: {response.text}"
                )
            
            data = response.json()
            events = data.get("items", [])
            
            # Transform events into our format
            holidays = []
            for event in events:
                start = event.get("start", {})
                end = event.get("end", {})
                
                # Handle all-day events (date) vs timed events (dateTime)
                start_date = start.get("date") or start.get("dateTime", "")
                end_date = end.get("date") or end.get("dateTime", "")
                is_all_day = "date" in start
                
                holiday = HolidayEvent(
                    id=event.get("id", ""),
                    summary=event.get("summary", ""),
                    description=event.get("description"),
                    start_date=start_date,
                    end_date=end_date,
                    is_all_day=is_all_day
                )
                holidays.append(holiday)
            
            return {
                "year": year,
                "month": month,
                "holidays": holidays,
                "count": len(holidays)
            }
    
    except httpx.HTTPError as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error communicating with Google Calendar API: {str(e)}"
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Unexpected error: {str(e)}"
        )


@router.get("/holidays/year/{year}")
async def get_holidays_for_year(year: int):
    """
    Fetch all holidays for a specific year
    
    Args:
        year: Year to fetch holidays for
    
    Returns:
        List of all holidays in the year
    """
    if not GOOGLE_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Google API key not configured. Please set GOOGLE_API_KEY in environment variables."
        )
    
    # Calculate start and end of the year
    start_date = datetime(year, 1, 1)
    end_date = datetime(year + 1, 1, 1)
    
    # Format dates for API
    time_min = start_date.isoformat() + "Z"
    time_max = end_date.isoformat() + "Z"
    
    # Build API URL
    url = f"{CALENDAR_API_BASE}/calendars/{HOLIDAY_CALENDAR_ID}/events"
    params = {
        "key": GOOGLE_API_KEY,
        "timeMin": time_min,
        "timeMax": time_max,
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": 100
    }
    
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(url, params=params)
            
            if response.status_code != 200:
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"Failed to fetch holidays from Google Calendar: {response.text}"
                )
            
            data = response.json()
            events = data.get("items", [])
            
            # Transform events into our format
            holidays = []
            for event in events:
                start = event.get("start", {})
                end = event.get("end", {})
                
                start_date = start.get("date") or start.get("dateTime", "")
                end_date = end.get("date") or end.get("dateTime", "")
                is_all_day = "date" in start
                
                holiday = HolidayEvent(
                    id=event.get("id", ""),
                    summary=event.get("summary", ""),
                    description=event.get("description"),
                    start_date=start_date,
                    end_date=end_date,
                    is_all_day=is_all_day
                )
                holidays.append(holiday)
            
            return {
                "year": year,
                "holidays": holidays,
                "count": len(holidays)
            }
    
    except httpx.HTTPError as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error communicating with Google Calendar API: {str(e)}"
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Unexpected error: {str(e)}"
        )

