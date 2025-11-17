from datetime import datetime, timedelta
from typing import Dict, DefaultDict
from collections import defaultdict
from fastapi import Request
from app.core.exceptions import RateLimitException


class SimpleRateLimiter:
    """Simple in-memory rate limiter for development"""
    
    def __init__(self):
        # Store request counts per IP: {ip: {endpoint: [(timestamp, count)]}}
        self.requests: DefaultDict[str, DefaultDict[str, list]] = defaultdict(lambda: defaultdict(list))
        self.limits = {
            "message_create": {"requests": 10, "window": 60},  # 10 messages per minute
            "default": {"requests": 100, "window": 60}  # 100 requests per minute for other endpoints
        }
    
    def is_allowed(self, request: Request, endpoint: str = "default") -> bool:
        """Check if request is allowed based on rate limits"""
        client_ip = request.client.host
        current_time = datetime.utcnow()
        
        # Get limits for this endpoint
        limit_config = self.limits.get(endpoint, self.limits["default"])
        max_requests = limit_config["requests"]
        window_seconds = limit_config["window"]
        
        # Clean old requests outside the time window
        cutoff_time = current_time - timedelta(seconds=window_seconds)
        self.requests[client_ip][endpoint] = [
            req_time for req_time in self.requests[client_ip][endpoint] 
            if req_time > cutoff_time
        ]
        
        # Check if we're under the limit
        current_requests = len(self.requests[client_ip][endpoint])
        
        if current_requests >= max_requests:
            return False
        
        # Add this request to the tracker
        self.requests[client_ip][endpoint].append(current_time)
        return True
    
    def check_rate_limit(self, request: Request, endpoint: str = "default"):
        """Check rate limit and raise exception if exceeded"""
        if not self.is_allowed(request, endpoint):
            limit_config = self.limits.get(endpoint, self.limits["default"])
            raise RateLimitException(
                f"Rate limit exceeded. Max {limit_config['requests']} requests per {limit_config['window']} seconds"
            )


# Global rate limiter instance
rate_limiter = SimpleRateLimiter()

